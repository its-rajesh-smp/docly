import PDF from "pdfkit";
import { mkdirSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
mkdirSync("photos/files", { recursive: true });
const manifest = [];
for (const id of ["handwritten_text", "printed_text"]) {
  const pdf = new PDF(),
    parts: Buffer[] = [];
  pdf.on("data", (b) => parts.push(b));
  const done = new Promise<void>((r) => pdf.on("end", r));
  pdf.image(id + ".jpg", 30, 50, { width: 540 });
  pdf.end();
  await done;
  const b = Buffer.concat(parts),
    name = id + ".pdf";
  writeFileSync("photos/files/" + name, b);
  manifest.push({
    name,
    group: "scan",
    size: b.length,
    sha256: createHash("sha256").update(b).digest("hex"),
    contentType: "application/pdf",
  });
}
writeFileSync("photos/manifest.json", JSON.stringify(manifest, null, 2));
