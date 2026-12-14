import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import assert from "node:assert/strict";
import { extract } from "../api/dist/rag/extract.js";
import { GeminiService } from "../api/dist/rag/gemini.service.js";
import { score, type Question } from "./checks.ts";

const read = (file: string) => JSON.parse(readFileSync(file, "utf8"));
const answers: (Question & { hybrid: ReturnType<typeof score> })[] =
  read("results.json").answers;
const passages = new Map<
  string,
  { name: string; content: string; locator: string }
>();
const corpus = read("manifest.json");
for (const file of corpus) {
  const bytes = readFileSync("files/" + file.name);
  assert.equal(createHash("sha256").update(bytes).digest("hex"), file.sha256);
  for (const part of await extract(new Uint8Array(bytes), file.contentType)) {
    const key = file.name + " / " + part.locator;
    assert(!passages.has(key), "Ambiguous source " + key);
    passages.set(key, { name: file.name, ...part });
  }
}
assert.equal(answers.length, 40);
const tasks = answers.map((q) => ({
  q,
  rows: q.hybrid.sources.map((key) => {
    const row = passages.get(key);
    assert(row, "Missing source " + key);
    return row;
  }),
}));
const model = new GeminiService();
async function replay({ q, rows }: (typeof tasks)[number]) {
  let text = "";
  for await (const delta of model.answer(
    q.question,
    rows,
    AbortSignal.timeout(100000),
  ))
    text += delta;
  assert(text.trim());
  const after = score(q, rows, text);
  return {
    category: q.category,
    question: q.question,
    expected: q.facts,
    before: q.hybrid,
    after,
  };
}
const results: Awaited<ReturnType<typeof replay>>[] = [];
console.log(
  "Verified",
  corpus.length,
  "documents and",
  passages.size,
  "passages",
);
for (let i = 0; i < tasks.length; i += 2) {
  const pair = await Promise.all(tasks.slice(i, i + 2).map(replay));
  results.push(...pair);
  writeFileSync("metadata-results.json", JSON.stringify(results, null, 2));
  console.log(
    results.length,
    pair.map((r) => r.category + " " + r.after.pass).join(", "),
  );
}
