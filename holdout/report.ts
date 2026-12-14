import { readFileSync, writeFileSync } from "node:fs";
import type { Question } from "./checks.ts";
type Mode = "vector" | "hybrid";
type Search = {
  category: string;
  question: string;
  vector: number | null;
  hybrid: number | null;
  vectorMs: number;
  hybridMs: number;
};
type Reply = {
  answer?: string;
  pass: boolean;
  refuses?: boolean;
  error?: string;
  ms?: number;
  refs?: number[];
  sources?: string[];
};
type Pair = Question & Record<Mode, Reply>;
const read = (key: string) => JSON.parse(readFileSync(key + ".json", "utf8"));
const results = read("results");
const queries: Search[] = results.retrieval;
const answers: Pair[] = results.answers;
const questions: Question[] = read("questions");
const audit = read("audit");
const lines: string[] = [];
function add(...text: string[]) {
  lines.push(...text, "");
}
function frac(count: number, total: number) {
  return total
    ? count + "/" + total + " (" + ((count * 100) / total).toFixed(1) + "%)"
    : "n/a";
}
function hits(rows: Search[], key: Mode, limit = 8) {
  return frac(
    rows.filter((q) => (q[key] ?? Infinity) <= limit).length,
    rows.length,
  );
}
function acc(rows: Pair[], key: Mode) {
  return frac(rows.filter((a) => a[key]?.pass).length, rows.length);
}
function clean(x: string) {
  return x.replaceAll("|", " / ").replace(/\s+/g, " ").trim();
}
function quote(a: Reply) {
  const refs = a.refs
    ?.map((n) => a.sources?.[n - 1])
    .filter(Boolean)
    .join("; ");
  return (
    (a.pass ? "Pass" : "Fail") +
    " — " +
    clean(a.answer || a.error || "No answer") +
    (refs ? " (" + refs + ")" : "")
  );
}
const single = queries.filter((r) => r.category !== "two documents");
const positive = answers.filter((r) => r.facts.length);
const negative = answers.filter((r) => !r.facts.length);
const categories = Array.from(new Set(queries.map((r) => r.category)));
const summary = (label: string, set: Search[], pair: Pair[]) =>
  "| " +
  [
    label,
    hits(set, "vector"),
    hits(set, "hybrid"),
    acc(pair, "vector"),
    acc(pair, "hybrid"),
  ].join(" | ") +
  " |";
add(
  "# Independent synthetic holdout",
  "Retrieval revision 6070297. Labels and question selection frozen at 95d375a. " +
    (results.finished ? "Completed " + results.finished : "Incomplete run."),
  "## Workload",
  "100 files, 600 PDF pages, 120 answerable questions and 4 negative controls. " +
    audit.reduce((n: number, f: { facts: number }) => n + f.facts, 0) +
    " labeled facts. " +
    audit.flatMap((f: any) => f.missed).length +
    " extraction misses. " +
    results.files.filter((f: any) => f.indexStatus === "READY").length +
    " files ready. " +
    results.vectorStats.split("|")[0] +
    " stored vectors. Indexing took " +
    (results.indexMs / 1000).toFixed(1) +
    " seconds including upload and polling.",
  "## Paired results",
  "Both queries use the same question vector, access scope and corpus. Retrieval requires all supporting passages in eight. For single-source questions the right passage ranked first in " +
    hits(single, "vector", 1) +
    " vector and " +
    hits(single, "hybrid", 1) +
    " hybrid searches. Two-document questions cannot be answered by a single chunk.",
  "",
  "| Question group | Vector top 8 | Hybrid top 8 | Vector cited answer | Hybrid cited answer |",
  "|---|---:|---:|---:|---:|",
  ...categories.map((c) =>
    summary(
      c,
      queries.filter((r) => r.category === c),
      answers.filter((r) => r.category === c),
    ),
  ),
  summary("All answerable", queries, positive),
  "",
  "Abstention on missing facts was " +
    acc(negative, "vector") +
    " for vector and " +
    acc(negative, "hybrid") +
    " for hybrid. These controls are separate from the positive answer score.",
  "",
  "The 36 answerable prompts and 4 negative controls were preselected. Hybrid answers came from the authenticated SSE API. The vector control used the same Gemini answer function with the original top-eight SQL results. Automatic grading checks expected numbers and supporting citations, not the truth of every sentence. Model samples can vary. See raw replies below.",
);
function median(values: number[]) {
  return values.sort((a, b) => a - b)[Math.floor(values.length / 2)];
}
add(
  "## Timing",
  "Median local SQL round trip including Prisma, excluding embedding: " +
    median(queries.map((q) => q.vectorMs)) +
    " ms for vector and " +
    median(queries.map((q) => q.hybridMs)) +
    " ms for hybrid. Median hybrid SSE completion: " +
    median(
      answers
        .map((q) => q.hybrid.ms)
        .filter((n): n is number => n !== undefined),
    ) +
    " ms. This is a local workload, not a capacity estimate.",
);
const misses = queries.filter((q) => !q.hybrid || !q.vector);
add(
  "## Retrieval misses",
  "A dash indicates missing support in the top eight. For multiple sources the rank is that of the last required passage.",
  "",
  "| Question | Expected evidence | Vector rank | Hybrid rank |",
  "|---|---|---:|---:|",
  ...misses.map(
    (r) =>
      "| " +
      r.question +
      " | " +
      questions
        .find((q) => q.question === r.question)!
        .facts.map((f) => f.file + (f.page ? " p. " + f.page : ""))
        .join("; ") +
      " | " +
      (r.vector ?? "-") +
      " | " +
      (r.hybrid ?? "-") +
      " |",
  ),
);
add(
  "## Generated answers",
  "| Question | Expected | Vector | Hybrid |",
  "|---|---|---|---|",
  ...answers.map(
    (q) =>
      "| " +
      q.question +
      " | " +
      (q.facts.map((f) => f.value).join(", ") || "Abstain") +
      " | " +
      quote(q.vector) +
      " | " +
      quote(q.hybrid) +
      " |",
  ),
);
writeFileSync("REPORT.md", lines.join("\n"));
console.log(lines.slice(0, 24).join("\n"));
