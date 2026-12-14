import { readFileSync } from "node:fs";
const cases = JSON.parse(readFileSync("cases.json", "utf8"));
const { checks } = JSON.parse(readFileSync("results.json", "utf8"));
let correct = 0;
for (const [i, r] of checks.entries()) {
  const c = cases[i];
  if (c.question !== r.question) throw Error("Question mismatch");
  const names = r.sources.map((s: { name: string }) => s.name.slice(8, -4));
  const match = names.length === (c.full ? 12 : 8);
  correct += Number(match);
  const missing = c.sources.filter((x: string) => !names.includes(x));
  const cited = Array.from(
    new Set(
      Array.from((r.answer as string).matchAll(/\[([\d, ]+)\]/g)).flatMap((m) =>
        m[1].split(",").map((x) => names[Number(x) - 1]),
      ),
    ),
  );
  console.log(
    i + 1,
    match ? "ok" : "WRONG ROUTE",
    missing.join(","),
    c.expected,
    r.answer,
    cited.join(","),
  );
}
console.log(correct, checks.length);
