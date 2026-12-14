import { readFileSync, writeFileSync } from "node:fs";
import { extract } from "../api/dist/rag/extract.js";

const results = JSON.parse(readFileSync("results.json", "utf8"));
const evidence = [];
for (const row of results.retrieval) {
  if (!row.page) continue;
  const id = row.question.match(/[A-Z]+-\d{4}/)?.[0];
  if (!id) throw new Error("Expected a cost centre identifier");
  const pages = await extract(
    new Uint8Array(readFileSync("files/" + row.file)),
    "application/pdf",
  );
  const matches = pages.filter((p) => p.content.includes(id));
  evidence.push({
    id,
    file: row.file,
    page: row.page,
    vectorRank: row.vectorRank,
    hybridRank: row.rank,
    matches: matches.length,
    exactMatch:
      matches.length === 1 &&
      matches[0].locator === "Page " + row.page &&
      matches[0].content.includes(row.expected),
  });
}
writeFileSync("pdf-check.json", JSON.stringify(evidence, null, 2));
console.log(
  "Exact PDF matches within target document",
  evidence.filter((s) => s.exactMatch).length,
  "/",
  evidence.length,
);
console.log(evidence.filter((s) => !s.vectorRank));
