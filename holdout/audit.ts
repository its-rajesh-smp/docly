import { readFileSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { extract } from "../api/dist/rag/extract.js";
import { supports, type Question } from "./checks.ts";

const corpus = JSON.parse(readFileSync("manifest.json", "utf8"));
const qs: Question[] = JSON.parse(readFileSync("questions.json", "utf8"));
const old = JSON.parse(
  readFileSync("../identifier-benchmark/manifest.json", "utf8"),
);
const previous = new Set(old.map((f: { sha256: string }) => f.sha256));
const findings = [];
for (const doc of corpus) {
  const bytes = readFileSync("files/" + doc.name);
  const hash = createHash("sha256").update(bytes).digest("hex");
  if (hash !== doc.sha256 || previous.has(hash))
    throw new Error("Unverified or duplicate file " + doc.name);
  const rows = await extract(new Uint8Array(bytes), doc.contentType);
  const facts = qs.flatMap((q) => q.facts).filter((f) => f.file === doc.name);
  const missed = facts.filter(
    (f) => !rows.some((r) => supports({ name: doc.name, ...r }, f)),
  );
  findings.push({
    file: doc.name,
    chunks: rows.length,
    facts: facts.length,
    missed,
  });
}
console.log(
  "Extraction check",
  findings.length,
  "files",
  findings.flatMap((f) => f.missed).length,
  "unmatched evidence items",
);
writeFileSync("audit.json", JSON.stringify(findings, null, 2));
