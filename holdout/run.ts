import { createServer } from "node:http";
import { createRequire } from "node:module";
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { createHash, randomUUID } from "node:crypto";
import { setTimeout as sleep } from "node:timers/promises";
import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../", import.meta.url));
const db = "docly_bench_" + randomUUID().replaceAll("-", "").slice(0, 12);
const user = process.env.POSTGRES_USER || "docly";
const docker = (...args: string[]) =>
  execFileSync("docker", ["compose", "exec", "-T", "db", ...args], {
    cwd: root,
    encoding: "utf8",
  }).trim();
const sql = (query: string) =>
  docker("psql", "-U", user, "-d", db, "-v", "ON_ERROR_STOP=1", "-Atc", query);
const objects = new Map<string, { bytes: Buffer; type: string }>();
const storage = createServer(async (req, res) => {
  const key = req.url!.split("?")[0];
  if (req.method === "PUT") {
    if (objects.has(key)) {
      res.writeHead(412);
      res.end();
      return;
    }
    objects.set(key, {
      bytes: Buffer.concat(await Array.fromAsync(req)),
      type: req.headers["content-type"]!,
    });
    res.end();
    return;
  }
  if (req.method === "DELETE") {
    objects.delete(key);
    res.writeHead(204);
    res.end();
    return;
  }
  const obj = objects.get(key);
  if (!obj) {
    res.writeHead(404);
    res.end();
    return;
  }
  res.setHeader("Content-Type", obj.type);
  res.setHeader("Content-Length", obj.bytes.length);
  res.end(obj.bytes);
});
const manifest = JSON.parse(readFileSync("manifest.json", "utf8"));
const multilingual = process.argv.includes("--languages");
const solar = process.argv.includes("--solar");
const routing = process.argv.includes("--routing");
const vision = process.argv.includes("--vision");
const photos = process.argv.includes("--photos");
assert.equal(
  manifest.length,
  solar ? 12 : routing ? 10 : vision ? 4 : photos ? 2 : 100,
);
assert(process.env.GEMINI_API_KEY, "GEMINI_API_KEY is required");
const report: any = { started: new Date(), files: [], checks: [] };
function save() {
  writeFileSync(
    multilingual || photos ? "ocr-results.json" : "results.json",
    JSON.stringify(report, null, 2),
  );
}
let app;
docker("createdb", "-U", user, db);
try {
  await new Promise<void>((r) => storage.listen(0, "127.0.0.1", r));
  const endpoint = "http://127.0.0.1:" + (storage.address() as any).port;
  delete process.env.DATABASE_URL;
  Object.assign(process.env, {
    POSTGRES_HOST: "127.0.0.1",
    POSTGRES_DB: db,
    AWS_ENDPOINT_URL_S3: endpoint,
    AWS_ACCESS_KEY_ID: "local",
    AWS_SECRET_ACCESS_KEY: "local",
    AWS_REGION: "us-east-1",
    AWS_BUCKET_NAME: "bench",
    JWT_SECRET: randomUUID(),
  });
  const require = createRequire(
    new URL("../api/package.json", import.meta.url),
  );
  execFileSync(
    process.execPath,
    [require.resolve("prisma/build/index.js"), "migrate", "deploy"],
    { cwd: root + "api", stdio: "inherit" },
  );
  const { NestFactory } = await import(
    require("node:url").pathToFileURL(require.resolve("@nestjs/core")).href
  );
  const { AppModule } = await import("../api/dist/app.module.js");
  app = await NestFactory.create(AppModule, {
    logger: ["warn"],
    abortOnError: false,
  });
  await app.listen(0, "127.0.0.1");
  const base = await app.getUrl();
  async function call(
    method: string,
    path: string,
    body?: any,
    expected = 200,
    token = "",
  ) {
    const r = await fetch(base + "/" + path, {
      method,
      headers: {
        "Content-Type": "application/json",
        ...(token ? { Authorization: "Bearer " + token } : {}),
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(165000),
    });
    assert.equal(
      r.status,
      expected,
      method + " " + path + " returned " + r.status,
    );
    if (expected === 204) return;
    if (r.headers.get("content-type")?.includes("text/event-stream")) return r;
    return r.json();
  }
  async function workspace() {
    const creds = {
      email: randomUUID() + "@example.com",
      password: randomUUID(),
    };
    await call("POST", "auth/sign-up", creds, 201);
    const { accessToken } = await call("POST", "auth/sign-in", creds);
    const request = (method: string, path: string, body?: any, status = 200) =>
      call(method, path, body, status, accessToken);
    const folder = async (name: string) =>
      "folders/" + (await request("POST", "folders", { name }, 201)).id;
    return { request, folder };
  }
  const owner = await workspace(),
    second = await workspace();
  const groups = {
    main: await owner.folder("Library"),
    scan: await owner.folder("Image only"),
    private: await second.folder("Private"),
  };
  const start = Date.now();
  for (const { name, contentType, size, sha256, group } of manifest) {
    const folder = groups[group as keyof typeof groups];
    const request = group === "private" ? second.request : owner.request;
    const bytes = readFileSync("files/" + name);
    assert.equal(createHash("sha256").update(bytes).digest("hex"), sha256);
    const ticket = await request(
      "POST",
      folder + "/files/upload-url",
      { name, contentType, size },
      201,
    );
    assert.equal(new URL(ticket.url).origin, endpoint);
    const r = await fetch(ticket.url, {
      method: "PUT",
      headers: ticket.headers,
      body: bytes,
    });
    assert.equal(r.status, 200);
    await request("POST", "files/" + ticket.file.id + "/complete");
  }
  report.uploadMs = Date.now() - start;
  console.log("Confirmed", objects.size, "uploads in", report.uploadMs, "ms");
  const list = async () => [
    ...(await owner.request("GET", groups.main + "/files")),
    ...(await owner.request("GET", groups.scan + "/files")),
    ...(await second.request("GET", groups.private + "/files")),
  ];
  for (let round = 0; round < 3; round++) {
    let files = await list();
    while (files.some((f) => f.indexStatus === "INDEXING")) {
      if (Date.now() - start > 1800000) throw new Error("Indexing timeout");
      report.files = files.map(({ name, indexStatus, indexError }) => ({
        name,
        indexStatus,
        indexError,
      }));
      save();
      console.log(
        "Elapsed",
        Math.round((Date.now() - start) / 1000),
        "s; ready",
        files.filter((f) => f.indexStatus === "READY").length,
        "failed",
        files.filter((f) => f.indexStatus === "FAILED").length,
      );
      await sleep(10000);
      files = await list();
    }
    const retry = files.filter(
      (f) => f.indexStatus === "FAILED" && f.indexError.includes("Embedding"),
    );
    if (!retry.length || round === 2) break;
    await sleep(30000);
    for (const f of retry)
      await (
        f.folderId === groups.private.split("/")[1] ? second : owner
      ).request("POST", "files/" + f.id + "/index", undefined, 202);
  }
  report.indexMs = Date.now() - start;
  const files = await list();
  report.files = files.map(({ name, indexStatus, indexError }) => ({
    name,
    indexStatus,
    indexError,
  }));
  if (multilingual || photos)
    report.ocr = JSON.parse(
      sql(
        `select coalesce(json_agg(row_to_json(t)), '[]') from (select f.name,c.position,c.content from chunks c join files f on f.id=c."fileId" where f.name like '%.pdf' order by f.name,c.position)t`,
      ),
    );
  report.vectorStats = sql(
    'select count(*),count(distinct "fileId"),min(vector_dims(embedding)),max(vector_dims(embedding)) from chunks',
  );
  save();
  const { checks } = multilingual
    ? await import("./languages/checks.ts")
    : await import("./checks.ts");
  if (solar || routing || vision || photos) {
    const prompts = solar
      ? JSON.parse(readFileSync("cases.json", "utf8")).map(
          (c: { question: string }) => c.question,
        )
      : routing
        ? [
            "What numbers appear in these scans?",
            "How many boats did the Bremer shipyard repair?",
            "List the values from every file.",
            "जयपुर पुस्तकालय ने कितनी नई किताबें खरीदीं?",
          ]
        : [
            "What does the whiteboard say?",
            "How much sodium is in one serving?",
            "What is the lighthouse code?",
            "How many boats did the Bremer shipyard repair?",
          ];
    for (const question of photos ? prompts.slice(0, 2) : prompts) {
      const response: Response = await owner.request(
        "POST",
        (photos ? groups.scan : groups.main) + "/chat",
        {
          question,
        },
      );
      const frames = (await response.text())
        .split("\n\n")
        .filter(Boolean)
        .map((s) => JSON.parse(s.slice(6)));
      assert(frames.at(-1).done);
      const answer = frames.map((f) => f.text || "").join("");
      console.log(answer);
      report.checks.push({
        question,
        answer,
        sources: frames[0].sources.map(({ name, locator, content }: any) => ({
          name,
          locator,
          content,
        })),
      });
      save();
    }
  } else
    await checks({
      owner,
      groups,
      files,
      report,
      save,
      app,
    });
  report.finished = new Date();
  save();
} finally {
  await app?.close();
  storage.close();
  docker("dropdb", "-U", user, db);
}
