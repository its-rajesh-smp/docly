import { mkdirSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import PDF from "pdfkit";
import Excel from "exceljs";
import { Document, Packer, Paragraph } from "docx";
mkdirSync("files", { recursive: true });
const names = [
  "Miso",
  "Pippin",
  "Clover",
  "Atlas",
  "Basil",
  "Suki",
  "Otis",
  "Fennel",
  "Dune",
  "Nori",
  "Poppy",
  "Mochi",
];
const stay = [18, 24, 7, 35, 12, 31, 22, 16, 28, 13, 39, 9];
const fee = [85, 120, 75, 160, 90, 105, 130, 80, 135, 95, 150, 70];
const species = [
  "cat",
  "dog",
  "rabbit",
  "dog",
  "cat",
  "cat",
  "dog",
  "rabbit",
  "dog",
  "cat",
  "dog",
  "rabbit",
];
const status = [
  "adopted",
  "foster",
  "adopted",
  "adopted",
  "foster",
  "adopted",
  "foster",
  "available",
  "available",
  "available",
  "adopted",
  "foster",
];
const manifest = [];
for (const [i, n] of names.entries()) {
  const lines = [
    "Admission record for " +
      n +
      ". Species: " +
      species[i] +
      ". Intake location: " +
      (i % 2 ? "Harbor" : "Hill") +
      ". Initial assessment: observation required. Estimated stay: 14 days.",
    "Disposition for " +
      n +
      ". Current status: " +
      status[i] +
      ". Actual shelter stay: " +
      stay[i] +
      " days. Listed adoption fee: $" +
      fee[i] +
      ".",
  ];
  let bytes: Buffer, ext: string, contentType: string;
  if (i < 6) {
    const pdf = new PDF(),
      parts: Buffer[] = [];
    pdf.on("data", (b) => parts.push(b));
    const done = new Promise<void>((r) => pdf.on("end", r));
    pdf.text(lines[0]).addPage().text(lines[1]);
    pdf.end();
    await done;
    bytes = Buffer.concat(parts);
    ext = "pdf";
    contentType = "application/pdf";
  } else if (i < 9) {
    const w = new Excel.Workbook();
    w.addWorksheet("Admission").addRows([
      ["Name", "Species", "Intake location", "Estimated stay (days)"],
      [n, species[i], i % 2 ? "Harbor" : "Hill", 14],
    ]);
    w.addWorksheet("Disposition").addRows([
      [
        "Name",
        "Current status",
        "Actual shelter stay (days)",
        "Listed adoption fee (USD)",
      ],
      [n, status[i], stay[i], fee[i]],
    ]);
    bytes = Buffer.from(await w.xlsx.writeBuffer());
    ext = "xlsx";
    contentType =
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
  } else {
    bytes = await Packer.toBuffer(
      new Document({
        sections: [{ children: lines.map((l) => new Paragraph(l)) }],
      }),
    );
    ext = "docx";
    contentType =
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
  }
  const name = "case-" + (201 + i) + "." + ext;
  writeFileSync("files/" + name, bytes);
  manifest.push({
    name,
    group: "main",
    contentType,
    size: bytes.length,
    sha256: createHash("sha256").update(bytes).digest("hex"),
  });
}
const cases = [
  ["How many days did Miso actually stay?", 18],
  ["Which intake location recorded Pippin?", "Harbor"],
  ["¿Qué especie es Clover?", "rabbit"],
  ["Atlas का गोद लेने का शुल्क कितना है?", 160],
  ["Basil est-il déjà adopté ?", "no, foster"],
  ["What was the estimated stay for Suki?", 14],
  ["What is the current status of Otis?", "foster"],
  ["How much is Fennel’s listed fee?", 80],
  ["Where was Dune admitted?", "Hill"],
  ["How long did Nori actually stay?", 13],
  ["Who adopted Poppy?", "unknown"],
  ["What color is Mochi?", "unknown"],
  ["Which animals are still available?", ["Fennel", "Dune", "Nori"]],
  ["Which rabbits are in foster care?", "Mochi"],
  ["How many cats have been adopted?", 2],
  ["Name the dog with the shortest actual stay.", "Otis"],
  [
    "Which animals stayed longer than initially estimated?",
    names.filter((_, i) => stay[i] > 14),
  ],
  ["What is the combined listed fee for adopted animals?", 575],
  ["How many days apart were the actual stays of Suki and Nori?", 18],
  ["Compare the intake locations of Miso and Atlas.", "Hill, Harbor"],
  [
    "List every animal and current status.",
    Object.fromEntries(names.map((n, i) => [n, status[i]])),
  ],
  [
    "Quels animaux ont des frais inférieurs à 85 dollars ?",
    ["Clover", "Fennel", "Mochi"],
  ],
  ["सभी जानवरों में सबसे लंबे समय तक कौन रहा?", "Poppy"],
  ["What percentage of the animals are in foster care?", "33.33%"],
].map(([question, expected], i) => ({ question, expected, full: i >= 12 }));
for (const [f, v] of Object.entries({ cases, manifest }))
  writeFileSync(f + ".json", JSON.stringify(v, null, 2));
