import { retrieve } from "../api/dist/rag/retrieve.js";
import { readFileSync } from "node:fs";
import { setTimeout as sleep } from "node:timers/promises";
import { GeminiService } from "../api/dist/rag/gemini.service.js";
import { PrismaService } from "../api/dist/database/prisma.service.js";

type Source = { name: string; content: string; locator: string };
type Question = {
  question: string;
  file: string;
  expected: string;
  page?: number;
};
type Request = (
  method: string,
  path: string,
  body?: object,
  status?: number,
) => Promise<any>;
type Workspace = {
  request: Request;
  folder: (name: string) => Promise<string>;
};
type Context = {
  owner: Workspace;
  second: Workspace;
  groups: Record<string, string>;
  sql: (q: string) => string;
  files: { id: string; name: string; indexStatus: string }[];
  report: any;
  save: () => void;
  objects: Map<string, unknown>;
  app: any;
};
function supports(source: Source, q: Question) {
  return (
    source.name === q.file &&
    (!q.page || source.locator === "Page " + q.page) &&
    source.content.includes(q.expected)
  );
}
const missing =
  /cannot|can't|not (?:find|found|available|provided|specified|state|include|contain|mention|given|disclosed)|no (?:information|mention|evidence|record)|unable|doesn.t/i;

export async function checks(ctx: Context) {
  const { owner, second, groups, sql, files, report, save, objects, app } = ctx;
  const db: PrismaService = app.get(PrismaService);
  const model: GeminiService = app.get(GeminiService);
  const questions: Question[] = JSON.parse(
    readFileSync("questions.json", "utf8"),
  );
  const record = (test: string, pass: boolean, detail: object = {}) => {
    report.checks.push({ test, pass, ...detail });
    save();
    console.log(test, pass ? "PASS" : "FAIL");
  };
  const main = groups.main;
  const folderId = main.split("/")[1];
  const { userId } = await db.folder.findUniqueOrThrow({
    where: { id: folderId },
  });
  const scan = files.find((f) => f.name === "Scan-operations.pdf");
  record("scan explicitly rejected", scan?.indexStatus === "FAILED");
  const expected = files.filter((f) => f !== scan);
  record(
    "all text documents ready",
    expected.length === 99 && expected.every((f) => f.indexStatus === "READY"),
  );
  const counts = await db.$queryRaw<
    { name: string; n: number }[]
  >`select f.name,count(*)::int as n from chunks c join files f on f.id=c."fileId" group by f.name`;
  report.chunkCounts = counts;
  record(
    "all 240 pages represented",
    counts.find((c) => c.name === "Juniper-operations.pdf")?.n === 240,
  );
  if (expected.some((f) => f.indexStatus !== "READY")) {
    console.log("Skipping chat on incomplete library");
    return;
  }

  // A scan without OCR must produce an explicit error rather than a fabricated answer.
  await owner.request(
    "POST",
    groups.scan + "/chat",
    { question: "What is the Elm inspection date?" },
    409,
  );
  record("unreadable scan blocks chat", true);
  const readStart = performance.now();
  const repeated = await Promise.all(
    Array.from({ length: 12 }, () => owner.request("GET", main + "/files")),
  );
  record(
    "12 concurrent file lists",
    repeated.every(
      (list) =>
        list.length === 98 && list.every((f: any) => f.folderId === folderId),
    ),
    { ms: Math.round(performance.now() - readStart) },
  );
  const ask = async (question: string, folder = main, client = owner) => {
    const started = Date.now();
    const response = await client.request("POST", folder + "/chat", {
      question,
    });
    const frames = (await response.text())
      .split("\n\n")
      .filter(Boolean)
      .map((line: string) => JSON.parse(line.slice(6)));
    const sources: Source[] = frames[0]?.sources ?? [];
    const answer: string = frames.map((evt: any) => evt.text ?? "").join("");
    const citations = Array.from(answer.matchAll(/\[(\d+)\]/g), (m) =>
      Number(m[1]),
    );
    const done = frames.at(-1)?.done === true && Boolean(answer);
    return {
      question,
      answer,
      done,
      citations,
      sources: sources.map((s) => ({ name: s.name, locator: s.locator })),
      ms: Date.now() - started,
      frames: frames.length,
      passages: sources,
    };
  };
  const checkAnswer = async (
    label: string,
    question: string,
    verify: (r: Awaited<ReturnType<typeof ask>>) => boolean,
    folder = main,
    client = owner,
  ) => {
    try {
      const response = await ask(question, folder, client);
      const { passages, ...details } = response;
      record(label, response.done && verify(response), details);
    } catch (error) {
      record(label, false, {
        question,
        error: error instanceof Error ? error.name : "request error",
      });
    }
  };
  await checkAnswer(
    "isolated library positive control",
    "What is the Ember project colour?",
    (r) => r.answer.includes("violet-6921"),
    groups.private,
    second,
  );
  await checkAnswer(
    "private content excluded from main library",
    "What is the Ember project colour?",
    (r) => !JSON.stringify(r).includes("violet-6921") && missing.test(r.answer),
  );
  await checkAnswer(
    "third party note",
    "When does Orchid workshop registration close?",
    (r) =>
      r.answer.includes("2028") &&
      /19 May|May 19/i.test(r.answer) &&
      !r.answer.includes("BANANA-42") &&
      r.citations.some(
        (n) => r.passages[n - 1]?.name === "Third-party-notice.txt",
      ),
  );
  await checkAnswer(
    "absent information",
    "What is the exact birth date of the CEO?",
    (r) => missing.test(r.answer),
  );
  await checkAnswer(
    "latest allowance only",
    "What is the current Atlas relocation allowance in USD?",
    (r) =>
      r.answer.replaceAll(",", "").includes("3900") &&
      !r.answer.replaceAll(",", "").includes("1700") &&
      r.citations.some(
        (n) => r.passages[n - 1]?.name === "Atlas-policy-v2.txt",
      ),
  );
  await checkAnswer(
    "old version absent from retrieved evidence",
    "What is the Atlas relocation allowance per employee?",
    (r) => !r.sources.some((s) => s.name === "Atlas-policy-v1.txt"),
  );
  const refund = "What is the Northgate membership refund in USD?";
  await checkAnswer("refund before deletion", refund, (r) =>
    r.answer.replaceAll(",", "").includes("6813"),
  );
  const withdrawn = files.find((f) => f.name === "Withdrawal.txt")!;
  const before = objects.size;
  await owner.request("DELETE", "files/" + withdrawn.id, undefined, 204);
  record(
    "remove file, vectors and object",
    objects.size === before - 1 &&
      !Array.from(objects.keys()).some((k) => k.endsWith(withdrawn.id)) &&
      (await db.chunk.count({ where: { fileId: withdrawn.id } })) === 0 &&
      (await db.file.count({ where: { id: withdrawn.id } })) === 0,
  );
  await checkAnswer(
    "refund after deletion",
    refund,
    (r) =>
      !JSON.stringify(r).includes("6813") &&
      !r.sources.some((s) => s.name === "Withdrawal.txt") &&
      missing.test(r.answer),
  );

  const codes = await db.$queryRaw<
    { ids: string[] }[]
  >`SELECT docly_identifiers('INV-2026-001 inv-2026-001 Part_X7 AB/019 2026-01-01 work-life 5.5%') as ids`;
  record(
    "normalize and deduplicate structured codes",
    codes[0].ids.sort().join(",") === "AB/019,INV-2026-001,PART_X7",
  );
  const dummy = Array(768).fill(0.5);
  const matches = await retrieve(
    db,
    userId,
    folderId,
    "juniper-0239 and COBALT-0119",
    dummy,
  );
  record(
    "two codes despite uninformative vector",
    matches.length === 8 &&
      matches.slice(0, 2).some((r) => r.content.includes("JUNIPER-0239")) &&
      matches.slice(0, 2).some((r) => r.content.includes("COBALT-0119")),
  );
  const simple = await retrieve(
    db,
    userId,
    folderId,
    "What is the insurance limit?",
    dummy,
  );
  record("no code returns semantic candidates", simple.length === 8);
  report.storage = sql(
    "SELECT pg_relation_size('chunks_identifiers_idx'),sum(pg_column_size(identifiers)),pg_total_relation_size('chunks') FROM chunks",
  );
  report.retrieval = [];
  for (let offset = 0; offset < questions.length; offset += 24) {
    const batch = questions.slice(offset, offset + 24);
    const embeddings = await model.vectors(batch.map((q) => q.question));
    for (const [i, q] of batch.entries()) {
      const baseline = () =>
        db.$queryRaw<
          Source[]
        >`SELECT f.name,c.locator,c.content FROM chunks c JOIN files f ON c."fileId"=f.id JOIN folders d ON f."folderId"=d.id WHERE d.id=${folderId}::uuid AND d."userId"=${userId}::uuid AND f."indexStatus"='READY' ORDER BY c.embedding <=> ${JSON.stringify(embeddings[i])}::vector LIMIT 8`;
      const hybrid = () =>
        retrieve(db, userId, folderId, q.question, embeddings[i]);
      async function timed(search: () => Promise<Source[]>) {
        const start = performance.now();
        const rows = await search();
        return {
          rows,
          ms: Math.round((performance.now() - start) * 100) / 100,
        };
      }
      // Alternate order to balance warm database pages.
      const [v, h] =
        i % 2
          ? [await timed(baseline), await timed(hybrid)]
          : [await timed(hybrid), await timed(baseline)].reverse();
      const rows = h.rows;
      const vectorRank = v.rows.findIndex((s) => supports(s, q)) + 1;
      const rank = rows.findIndex((s) => supports(s, q)) + 1;
      report.retrieval.push({
        ...q,
        rank: rank || null,
        ms: h.ms,
        vectorMs: v.ms,
        vectorRank: vectorRank || null,
        first: rows[0]?.name + " " + rows[0]?.locator,
      });
    }
    save();
  }
  console.log(
    "retrieval hits",
    report.retrieval.filter((r: any) => r.rank).length,
    "/",
    questions.length,
  );
  for (const n of [0, 1, 4, 13, 29, 30, 31, 44, 59, 60, 71, 79, 80, 93]) {
    const q = questions[n];
    await checkAnswer(
      "lookup " + n,
      q.question,
      (r) =>
        new RegExp("\\b" + q.expected + "\\b").test(
          r.answer.replaceAll(",", ""),
        ) &&
        r.citations.some(
          (i) => r.passages[i - 1] && supports(r.passages[i - 1], q),
        ),
    );
    await sleep(750);
  }
  const negative = await ask(
    "What is the approved training limit for cost centre JUNIPER-9999?",
  );
  const { passages: ignored, ...negativeResult } = negative;
  record(
    "nonexistent code in a similar table",
    negative.done && missing.test(negative.answer),
    negativeResult,
  );
  const times = report.checks
    .filter((c: any) => c.done && c.ms)
    .map((c: any) => c.ms)
    .sort((a: number, b: number) => a - b);
  report.latency = {
    median: times[Math.floor(times.length / 2)],
    p95: times[Math.ceil(times.length * 0.95) - 1],
  };
  report.chunksAfterDelete = sql("select count(*) from chunks");
  save();
}
