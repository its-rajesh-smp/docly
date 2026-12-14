import { readFileSync } from "node:fs";
import { setTimeout as sleep } from "node:timers/promises";
import { GeminiService } from "../api/dist/rag/gemini.service.js";
import { PrismaService } from "../api/dist/database/prisma.service.js";
import { retrieve } from "../api/dist/rag/retrieve.js";

type Fact = { file: string; needle: string; value: string; page?: number };
export type Question = {
  category: string;
  question: string;
  facts: Fact[];
  live: boolean;
};
type Passage = { name: string; locator: string; content: string };
type Context = {
  owner: {
    request: (
      method: string,
      url: string,
      body: object,
      status?: number,
    ) => Promise<Response>;
  };
  groups: { main: string; scan: string };
  app: any;
  report: any;
  save: () => void;
  files: { indexStatus: string }[];
};

function includesNumber(text: string, value: string) {
  return new RegExp("(?<![0-9])" + value + "(?![0-9])").test(
    text.replace(/,(?=\d{3}\b)/g, ""),
  );
}

export function supports(p: Passage, f: Fact) {
  if (p.name !== f.file || (f.page && p.locator !== "Page " + f.page))
    return false;
  if (f.file.endsWith(".csv"))
    return p.content.split("\n").some((row) => {
      const cells = row.split(",");
      return cells[1] === f.needle && cells[3] === f.value;
    });
  if (f.file.endsWith(".xlsx") && !p.locator.startsWith("Spring")) return false;
  return p.content
    .split(f.file.endsWith(".xlsx") || f.file.endsWith(".csv") ? "\n" : "\0")
    .some((row) => row.includes(f.needle) && includesNumber(row, f.value));
}
function rank(rows: Passage[], q: Question) {
  const positions = q.facts.map((f) => rows.findIndex((p) => supports(p, f)));
  return positions.includes(-1) ? null : Math.max(...positions) + 1;
}

export function score(q: Question, passages: Passage[], answer: string) {
  const refs = Array.from(
    answer.matchAll(/\[([0-9]+(?:\s*,\s*[0-9]+)*)\]/g),
  ).flatMap((m) => m[1].split(",").map(Number));
  const refuses =
    /cannot|can't|unable|no (?:information|record|mention|data|evidence|specific)|not (?:available|find|provided|specified|given|listed|include|contain|mention|in |state|found)|doesn.t (?:mention|contain|include)/i.test(
      answer,
    );
  const text = answer.replace(/\[[0-9, ]+\]/g, "");
  const values = q.facts.every((f) => includesNumber(text, f.value));
  const cited = q.facts.every((f) =>
    refs.some((n) => passages[n - 1] && supports(passages[n - 1], f)),
  );
  const valid = refs.every((n) => n > 0 && n <= passages.length);
  return {
    answer,
    refs,
    refuses,
    values,
    cited,
    pass: q.facts.length ? values && cited && valid && !refuses : refuses,
    sources: passages.map((p) => p.name + " / " + p.locator),
  };
}

export async function checks({
  owner,
  groups,
  app,
  report,
  save,
  files,
}: Context) {
  if (files.some((f) => f.indexStatus !== "READY"))
    throw new Error("Corpus incomplete");
  const db: PrismaService = app.get(PrismaService);
  const model: GeminiService = app.get(GeminiService);
  const folderId = groups.main.split("/")[1];
  const { userId } = await db.folder.findUniqueOrThrow({
    where: { id: folderId },
  });
  const qs: Question[] = JSON.parse(readFileSync("questions.json", "utf8"));
  const samples: { q: Question; baseline: Passage[] }[] = [];
  report.retrieval = [];
  report.answers = [];
  for (let start = 0; start < qs.length; start += 20) {
    const batch = qs.slice(start, start + 20);
    const vectors = await model.vectors(batch.map((q) => q.question));
    for (const [i, q] of batch.entries()) {
      const v = vectors[i];
      const baseline = () =>
        db.$queryRaw<
          Passage[]
        >`SELECT f.name,c.locator,c.content FROM chunks c JOIN files f ON c."fileId"=f.id JOIN folders d ON f."folderId"=d.id WHERE d.id=${folderId}::uuid AND d."userId"=${userId}::uuid AND f."indexStatus"='READY' ORDER BY c.embedding <=> ${JSON.stringify(v)}::vector LIMIT 8`;
      const hybrid = () => retrieve(db, userId, folderId, q.question, v);
      async function time(fn: () => Promise<Passage[]>) {
        const t = performance.now();
        const rows = await fn();
        return { rows, ms: +(performance.now() - t).toFixed(2) };
      }
      const [a, b] =
        i % 2
          ? [await time(baseline), await time(hybrid)]
          : [await time(hybrid), await time(baseline)].reverse();
      if (q.live) samples.push({ q, baseline: a.rows });
      if (q.facts.length)
        report.retrieval.push({
          category: q.category,
          question: q.question,
          vector: rank(a.rows, q),
          hybrid: rank(b.rows, q),
          vectorMs: a.ms,
          hybridMs: b.ms,
        });
    }
    save();
  }
  console.log(
    "Top eight",
    report.retrieval.filter((e: any) => e.vector).length,
    report.retrieval.filter((e: any) => e.hybrid).length,
  );
  async function live(q: Question) {
    const start = performance.now();
    const response = await owner.request("POST", groups.main + "/chat", {
      question: q.question,
    });
    const frames = (await response.text())
      .split("\n\n")
      .filter(Boolean)
      .map((line) => JSON.parse(line.slice(6)));
    if (!frames.at(-1).done) throw new Error("SSE response incomplete");
    return {
      ...score(q, frames[0].sources, frames.map((e) => e.text || "").join("")),
      ms: Math.round(performance.now() - start),
    };
  }
  async function control(q: Question, baseline: Passage[]) {
    let answer = "";
    for await (const text of model.answer(
      q.question,
      baseline,
      AbortSignal.timeout(95000),
    ))
      answer += text;
    if (!answer.trim()) throw new Error("Empty baseline");
    return score(q, baseline, answer);
  }
  async function attempt(fn: () => Promise<any>) {
    for (let n = 0; n < 3; n++) {
      try {
        return await fn();
      } catch (error) {
        if (n === 2)
          return {
            error: error instanceof Error ? error.name : "error",
            pass: false,
          };
        await sleep((n + 1) * 5000);
      }
    }
  }
  for (const [i, { q, baseline }] of samples.entries()) {
    const [vector, hybrid] = await Promise.all([
      attempt(() => control(q, baseline)),
      attempt(() => live(q)),
    ]);
    report.answers.push({ ...q, vector, hybrid });
    console.log("Answer", i + 1, q.category, vector.pass, hybrid.pass);
    save();
  }
}
