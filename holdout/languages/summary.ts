import { readFileSync } from "node:fs";
import type { Question, score } from "../checks.ts";
type Check = Question & ReturnType<typeof score>;
const rows: Check[] = JSON.parse(readFileSync("results.json", "utf8")).checks;
if (rows.length !== 22) throw Error("Incomplete run");
for (const group of ["local", "English", "missing"]) {
  const checks = rows.filter(
    (r) =>
      (["English", "missing"].includes(r.category) ? r.category : "local") ===
      group,
  );
  const hits = checks.filter(
    (r) =>
      r.facts.length &&
      r.sources.some((s) => s.startsWith(r.facts[0].file + " / ")),
  );
  console.log(group, {
    questions: checks.length,
    hits: hits.length,
    passed: checks.filter((r) => r.pass).length,
  });
  for (const r of checks)
    console.log(r.category, r.facts[0]?.value, r.pass, r.answer);
}
