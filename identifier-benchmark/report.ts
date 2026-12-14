import { readFileSync, writeFileSync } from "node:fs";

interface Result {
  test: string;
  pass: boolean;
  answer?: string;
  question?: string;
  expected?: string;
  ms?: number;
  sources?: { name: string; locator: string }[];
  citations?: number[];
  error?: string;
}
interface Lookup {
  vectorRank: number | null;
  vectorMs: number;
  file: string;
  page?: number;
  rank: number | null;
  expected: string;
  question: string;
  first: string;
  ms: number;
}
const read = (path: string) => JSON.parse(readFileSync(path, "utf8"));
const run = read("results.json");
const questions = read("questions.json");
const rows: Lookup[] = run.retrieval ?? [];
const checks: Result[] = run.checks;
const lookups = checks.filter((c) => c.test.startsWith("lookup "));
const lines: string[] = [];
function add(...text: string[]) {
  lines.push(...text, "");
}
function clean(value: string) {
  return value.replaceAll("|", " / ").replace(/\s+/g, " ").trim();
}
function rate(a: number, b: number) {
  return b ? a + "/" + b + " (" + ((100 * a) / b).toFixed(1) + "%)" : "n/a";
}
function table(items: Lookup[], label: string) {
  return (
    "| " +
    label +
    " | " +
    rate(items.filter((i) => i.rank === 1).length, items.length) +
    " | " +
    rate(items.filter((i) => i.rank).length, items.length) +
    " |"
  );
}
add(
  "# Docly backend benchmark",
  "Run started " +
    run.started +
    ". " +
    (run.finished ? "Finished " + run.finished + "." : "Incomplete run."),
);
const ready = run.files.filter((f: any) => f.indexStatus === "READY");
const failed = run.files.filter((f: any) => f.indexStatus === "FAILED");
add(
  "## Ingestion",
  "- " +
    run.files.length +
    " uploads confirmed in " +
    (run.uploadMs / 1000).toFixed(1) +
    " seconds using local object storage.",
  "- " +
    ready.length +
    " files ready, " +
    failed.length +
    " failed. Time to final observed status was " +
    (run.indexMs / 1000).toFixed(1) +
    " seconds including upload and polling.",
  ...failed.map((f: any) => "- " + f.name + " — " + f.indexError),
  "- Vector count, distinct files, minimum dimensions and maximum dimensions were " +
    String(run.vectorStats).split("|").join(", ") +
    ".",
);
if (rows.length) {
  const baseline = rows.map((row) => ({ ...row, rank: row.vectorRank }));
  const percentile = (samples: number[], p: number) =>
    samples.sort((a, b) => a - b)[Math.ceil(p * samples.length) - 1];
  const latency = (items: Lookup[], key: "ms" | "vectorMs") => {
    const times = items.map((row) => row[key]);
    return [percentile(times, 0.5), percentile(times, 0.95)].join(" / ");
  };
  const [gin, arrays, total] = run.storage.split("|").map(Number);
  add(
    "## Paired comparison",
    "Both methods use identical embeddings, files and access filters. The order alternates by question to reduce cache bias. SQL timings include Prisma overhead, exclude Gemini and measure one local run.",
    "",
    "| Method | First result | Within eight |",
    "|---|---:|---:|",
    table(baseline, "Vector"),
    table(rows, "Hybrid"),
    "",
    "| Median / p95 in ms | Vector | Hybrid |",
    "|---|---:|---:|",
    ...[
      ["All", rows],
      ["Coded", rows.filter((q) => /\w-\d/.test(q.question))],
      ["General", rows.filter((q) => !/\w-\d/.test(q.question))],
    ].map(
      ([label, items]) =>
        "| " +
        label +
        " | " +
        latency(items as Lookup[], "vectorMs") +
        " | " +
        latency(items as Lookup[], "ms") +
        " |",
    ),
    "",
    "GIN main fork " +
      gin +
      " bytes. Stored identifier values " +
      arrays +
      " bytes. Total chunks relation including all indexes and TOAST " +
      total +
      " bytes. These sizes are approximate overhead indicators, not a measured disk delta.",
    "",
    "Recovered top-eight misses: " +
      rows
        .filter((q) => !q.vectorRank && q.rank)
        .map((q) => q.file + " page " + q.page)
        .join(", ") +
      ".",
    "Lost top-eight hits: " +
      rows.filter((q) => q.vectorRank && !q.rank).length +
      ".",
  );
  add(
    "## Retrieval",
    "A hit means the expected file, PDF page where applicable, and answer string occurred in one retrieved passage. The same vector query as the API ran with batched Gemini questions. This measures candidate retrieval, independently of answer generation.",
    "| Format | First result | Within eight |",
    "|---|---:|---:|",
    ...["pdf", "docx", "xlsx", "csv", "txt"].map((ext) =>
      table(
        rows.filter((q) => q.file.endsWith("." + ext)),
        ext.toUpperCase(),
      ),
    ),
    table(rows, "All"),
  );
  add(
    "## API answers",
    "The end-to-end lookup sample passed " +
      rate(lookups.filter((c) => c.pass).length, lookups.length) +
      ". A pass requires the expected number plus a citation to supporting text. See the actual replies below. These checks use string matching and do not judge every claim in an answer.",
  );
  if (run.latency)
    add(
      "Median completed SSE request time was " +
        (run.latency.median / 1000).toFixed(2) +
        " s. The 95th percentile was " +
        (run.latency.p95 / 1000).toFixed(2) +
        " s. This includes generation, not just time to first token.",
    );
}
add(
  "## Scenarios",
  "| Scenario | Result | Observed answer or detail |",
  "|---|---|---|",
  ...checks.map((c) => {
    const q = questions.find((q: Lookup) => q.question === c.question);
    const isLookup = c.test.startsWith("lookup ");
    const refs = c.citations
      ?.map((i) => c.sources?.[i - 1])
      .filter(Boolean)
      .map((s) => s!.name + " " + s!.locator)
      .join(", ");
    return (
      "| " +
      (isLookup
        ? clean(c.question!) + " (expected " + q.expected + ")"
        : c.test) +
      " | " +
      (c.pass ? "Pass" : "Fail") +
      " | " +
      clean(c.answer ?? c.error ?? (c.ms ? c.ms + " ms" : "See results.json")) +
      (refs ? " — " + refs : "") +
      " |"
    );
  }),
);
add(
  "## PDF diagnostics",
  "See [pdf-check.json](pdf-check.json) for exact identifier matches within each expected PDF. This is an offline extraction check, independent of the API. Compare each exactMatch to vectorRank. A null rank means the expected page and value were absent from the top eight.",
);
add(
  "## Interpretation",
  "The corpus is synthetic and deliberately repetitive. One user owns the main library and the scanned PDF in separate folders. A second owns the private control document. The withdrawal record is deleted before the retrieval benchmark. The negative controls test observed behavior in these scenarios and cannot establish universal isolation or accuracy. The storage double has no real AWS policy, signature verification, CORS, or version retention. The image-only PDF is expected to fail extraction until OCR is added.",
);
writeFileSync("REPORT.md", lines.join("\n"));
console.log("Full report written to REPORT.md");
