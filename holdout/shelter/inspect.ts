import { readFileSync } from "node:fs";
const cases = JSON.parse(readFileSync("cases.json", "utf8"));
const { checks, vectorStats } = JSON.parse(
  readFileSync("results.json", "utf8"),
);
console.log(vectorStats);
for (const [i, r] of checks.entries()) {
  const c = cases[i];
  if (c.question !== r.question) throw Error("Wrong order");
  console.log(
    i + 1,
    r.sources.length === (c.full ? 21 : 8) ? "ok" : "MISROUTE",
    r.sources.length,
    r.answer,
  );
}
