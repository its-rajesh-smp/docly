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
  await scanResponse.text();
  for (const q of JSON.parse(readFileSync("questions.json", "utf8"))) {
    const r = await owner.request("POST", groups.main + "/chat", {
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
    report.checks.push({ ...q, ...result });
    save();
    console.log(q.category, result.pass, result.answer);
  }
}
