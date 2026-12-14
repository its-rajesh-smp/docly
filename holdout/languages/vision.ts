import PDF from "pdfkit";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
mkdirSync("vision/files", { recursive: true });
const manifest = [];
for (const name of ["handwritten_text", "mixed", "text", "german"]) {
  let b: Buffer;
  if (name === "handwritten_text" || name === "german")
    b = readFileSync(
      name === "german"
        ? "files/scan-6.pdf"
        : "photos/files/handwritten_text.pdf",
    );
  else {
    const pdf = new PDF(),
      parts: Buffer[] = [];
    pdf.on("data", (b) => parts.push(b));
    const done = new Promise<void>((r) => pdf.on("end", r));
    if (name === "text") pdf.text("The lighthouse code is 31582.");
    else
      pdf
        .text("Product packaging")
        .addPage()
        .addPage()
        .text("Label")
        .image("printed_text.jpg", 30, 100, { width: 540 });
    pdf.end();
    await done;
    b = Buffer.concat(parts);
  }
  writeFileSync("vision/files/" + name + ".pdf", b);
  manifest.push({
    name: name + ".pdf",
    group: "main",
    size: b.length,
    sha256: createHash("sha256").update(b).digest("hex"),
    contentType: "application/pdf",
  });
}
writeFileSync("vision/manifest.json", JSON.stringify(manifest, null, 2));
