import { score, checks as original } from "../checks.ts";
import { readFileSync } from "node:fs";
export async function checks({
  owner,
  groups,
  report,
  save,
}: Parameters<typeof original>[0]) {
  const scanStatus = report.files.some(
    (f: { name: string; indexStatus: string }) =>
      f.name.startsWith("scan-") && f.indexStatus !== "READY",
  )
    ? 409
    : 200;
  const scanResponse = await owner.request(
    "POST",
    groups.scan + "/chat",
    { question: "What numbers appear in these scans?" },
    scanStatus,
  );
  report.scanStatus = scanResponse.status;
  report.scanResponse = await scanResponse.text();
  const questions = JSON.parse(readFileSync("questions.json", "utf8"));
  async function ask(folder: string, q: import("../checks.ts").Question) {
    const r = await owner.request("POST", folder + "/chat", {
      question: q.question,
    });
    const frames = (await r.text())
      .split("\n\n")
      .filter(Boolean)
      .map((s) => JSON.parse(s.slice(6)));
    if (!frames.at(-1).done) throw Error("incomplete stream");
    const result = score(
      q,
      frames[0].sources,
      frames.map((f) => f.text || "").join(""),
    );
    (folder === groups.main ? report.checks : report.scanChecks).push({
      ...q,
      ...result,
    });
    save();
    console.log(q.category, result.pass, result.answer);
  }

  for (const q of questions) await ask(groups.main, q);
  report.scanChecks = [];
  if (scanStatus === 200) {
    for (const [offset, index] of [0, 1, 3, 4, 5, 6, 8, 9].entries()) {
      const value = String(9402 + offset);
      await ask(groups.scan, {
        category: "scan",
        live: true,
        question: questions[index * 2 + 1].question,
        facts: [
          {
            needle: value,
            value,
            file: "scan-" + (offset + 2) + ".pdf",
            page: 1,
          },
        ],
      });
    }
  }
}
