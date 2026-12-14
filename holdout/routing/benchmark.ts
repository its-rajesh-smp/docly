import { decideScope } from "../../api/dist/rag/decision.js";
import { readFileSync, writeFileSync } from "node:fs";
const lookups = JSON.parse(
  readFileSync("../languages/questions.json", "utf8"),
).map((q: { question: string }) => q.question);
const broad = [
  "What numbers appear in these scans?",
  "List the values from every file.",
  "Compare the two contracts",
  "Give a summary of each report",
  "Add up all invoice amounts",
  "इन सभी दस्तावेज़ों में कौन से अंक हैं?",
  "Liste les chiffres de chaque document.",
  "Vergleiche alle Verträge",
  "What are the common themes across my reports?",
  "How many invoices are there in total?",
];
const fresh = process.argv.includes("--fresh");
const results = [];
for (const [full, questions] of [
  [
    false,
    fresh
      ? [
          "When does my lease expire?",
          "What is the price on receipt R7?",
          "How many people attended the Oslo event?",
          "Cu?l es el plazo de pago del contrato Delta?",
          "আমার ছুটি কত দিনের?",
          "Which bank issued the March statement?",
        ]
      : lookups,
  ],
  [
    true,
    fresh
      ? [
          "Show the due date for each receipt",
          "Which policy has the shortest notice period?",
          "Sum my spending across these bills",
          "Give one takeaway per PDF",
          "सभी फाइलों के नाम और तारीखें बताओ",
          "Compare rent in the January and July leases",
        ]
      : broad,
  ],
] as const) {
  for (let i = 0; i < questions.length; i += 3) {
    results.push(
      ...(await Promise.all(
        questions.slice(i, i + 3).map(async (question: string) => {
          const start = performance.now();
          const route = await decideScope(
            question,
            new AbortController().signal,
          );
          return {
            question,
            expectedFull: full,
            ...route,
            ms: Math.round(performance.now() - start),
          };
        }),
      )),
    );
  }
}
writeFileSync(
  fresh ? "fresh.json" : "decisions.json",
  JSON.stringify(results, null, 2),
);
console.log(
  results.filter(
    (r) => r.full !== r.expectedFull || r.choice === "unavailable",
  ),

  results.map((r) => r.ms).sort((a, b) => a - b)[
    Math.floor(results.length / 2)
  ],
);
