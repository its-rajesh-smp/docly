import { decideScope } from "../../api/dist/rag/decision.js";
import { readFileSync, writeFileSync } from "node:fs";
const read = (s: string) => JSON.parse(readFileSync(s + ".json", "utf8"));
const fresh = [
  "When is the Atlas grant deadline?",
  "How many seats does auditorium B have?",
  "Was the Orion permit renewed?",
  "Who signed the Westwood agreement?",
  "Combien coûte une nuit au chalet Bleu ?",
  "¿Cuántos días dura la garantía de Luna?",
  "What is the total charge printed on receipt 908?",
  "What was the average temperature recorded in Quito last Tuesday?",
  "Which grant expires first?",
  "Find every permit issued before June",
  "How many venues can seat at least 300 people?",
  "Rank the cabins by nightly rate",
  "Compare the warranty lengths of Luna and Sol",
  "Sum the fees from these receipts",
  "Quels dossiers sont encore ouverts ?",
  "Give one sentence per application",
].map((question, i) => ({ question, expectedFull: i >= 8 }));
for (const [name, rows] of Object.entries({
  initial: read("../routing/decisions"),
  independent: read("../routing/fresh"),
  solar: read("../solar/cases"),
  new: fresh,
})) {
  const out = [];
  for (let i = 0; i < rows.length; i += 4)
    out.push(
      ...(await Promise.all(
        rows
          .slice(i, i + 4)
          .map(
            async (r: {
              question: string;
              expectedFull?: boolean;
              full: boolean;
            }) => {
              const start = performance.now();
              const route = await decideScope(
                r.question,
                new AbortController().signal,
              );
              return {
                question: r.question,
                expectedFull: r.expectedFull ?? r.full,
                ...route,
                ms: Math.round(performance.now() - start),
              };
            },
          ),
      )),
    );
  writeFileSync(name + ".json", JSON.stringify(out, null, 2));
  console.log(
    name,
    out
      .filter((r) => r.choice === "unavailable" || r.full !== r.expectedFull)
      .map((r) => r.question),
  );
}
