import PDF from "pdfkit";
import { Document, Packer, Paragraph, HeadingLevel } from "docx";
import Excel from "exceljs";
import { writeFile, mkdir } from "node:fs/promises";
import { createHash } from "node:crypto";
import assert from "node:assert/strict";

let seed = 7512983;
function random(max: number) {
  seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
  return Math.floor((seed / 4294967296) * max);
}
const places =
  "Briarwick Durness Elmhurst Fallowby Glenhaven Hillcross Ingleby Jarrow Kingsmere Lanford Millhaven Norbrook Oakleigh Penfield Rosedale Stonewick Thornbury Upton Valeport Windmere Yarrow Zetland Ashford Brambleton".split(
    " ",
  );
const types = {
  txt: "text/plain",
  csv: "text/csv",
  pdf: "application/pdf",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
};
type Fact = { file: string; needle: string; value: string; page?: number };
const manifest: object[] = [],
  questions: {
    category: string;
    question: string;
    facts: Fact[];
    live: boolean;
  }[] = [];
function ask(category: string, question: string, facts: Fact[], live: boolean) {
  questions.push({ category, question, facts, live });
}
async function save(name: string, content: string | Buffer, pages = 0) {
  const bytes = Buffer.from(content);
  manifest.push({
    name,
    size: bytes.length,
    sha256: createHash("sha256").update(bytes).digest("hex"),
    pages,
    group: "main",
    contentType: types[name.split(".").pop() as keyof typeof types],
  });
  await writeFile("files/" + name, bytes);
}
await mkdir("files", { recursive: true });
const formats = ["separated", "compact", "numeric", "dotted"];
for (let i = 0; i < 12; i++) {
  const city = places[i],
    file = city + "-transit.pdf",
    pages = i === 0 ? 160 : 40;
  const doc = new PDF({ autoFirstPage: false, margin: 42, size: "A4" });
  const buffers: Buffer[] = [];
  const done = new Promise<void>((r) => doc.on("end", r));
  doc.on("data", (c) => buffers.push(c));
  const targets = [2 + random(10), 15 + random(9), pages - 2 - random(10)];
  for (let page = 1; page <= pages; page++) {
    const serial = String(730000 + i * 500 + page);
    const code = ["TX/" + serial, "TX" + serial, serial, "TX." + serial][i % 4];
    const destination = places[(i + page) % 24];
    const dwell = 1100 + random(8000),
      bays = 10 + random(70),
      minutes = 30 + random(60);
    doc
      .addPage()
      .font("Helvetica-Bold")
      .fillColor("#793848")
      .fontSize(12)
      .text(
        city.toUpperCase() + "   /   NIGHT TRANSIT     •     TIMETABLE " + page,
      );
    doc
      .moveDown()
      .fontSize(26)
      .fillColor("#242535")
      .text("Service " + code);
    doc
      .moveDown()
      .fontSize(13)
      .font("Helvetica")
      .text(
        "Route from " +
          city +
          " to " +
          destination +
          ". All connections below depart on the same service day. Times use the local clock. Bus changes at the interchange require a separate pass.",
        { lineGap: 4 },
      );
    doc.moveDown().font("Helvetica-Bold").text("Transfer conditions");
    doc
      .moveDown()
      .font("Helvetica")
      .text(
        "Allow " +
          minutes +
          " minutes for the standard interchange. Wheelchair boarding is available from platform " +
          bays +
          ". The maximum overnight cycle storage charge is " +
          dwell +
          " cents per bicycle. The first hour of parking is complimentary.",
        { lineGap: 4 },
      );
    for (let row = 0; row < 8; row++) {
      const y = 343 + row * 39;
      const fields =
        row === 0
          ? ["Stop", "Departure", "Bay", "Seats"]
          : [
              places[(page + row * 3) % 24],
              12 + row + ":" + String(random(60)).padStart(2, "0"),
              String(random(10) + 1),
              String(100 + random(500)),
            ];
      doc
        .rect(42, y, 505, 38)
        .fill(row === 0 ? "#793848" : row % 2 ? "#f9f0f1" : "#f5f5f5");
      fields.forEach((v, j) =>
        doc
          .fontSize(12)
          .fillColor(row ? "#242535" : "white")
          .text(v, [56, 235, 357, 450][j], y + 12, { lineBreak: false }),
      );
      if (row === 5 && page === targets[1])
        ask(
          formats[i % 4],
          "On service " +
            code +
            ", how many seats are listed at " +
            fields[0] +
            "?",
          [{ file, needle: code, value: fields[3], page }],
          true,
        );
    }
    doc
      .fillColor("#555555")
      .fontSize(11)
      .text(
        "Temporary route diversions override this schedule only when confirmed by the dispatcher. Transfers are subject to available seats.",
        42,
        688,
      );
    doc.text(
      "Training copy   /   " +
        city +
        " transit board   /   " +
        page +
        " of " +
        pages,
      42,
      766,
    );
    if (page === targets[0])
      ask(
        formats[i % 4],
        "For the " +
          city +
          " route with reference " +
          code +
          ", which platform handles wheelchair boarding?",
        [{ file, needle: code, value: String(bays), page }],
        false,
      );
    if (page === targets[2])
      ask(
        formats[i % 4],
        "What is the overnight bicycle fee ceiling in cents for " + code + "?",
        [{ file, needle: code, value: String(dwell), page }],
        i % 3 === 0,
      );
  }
  doc.end();
  await done;
  await save(file, Buffer.concat(buffers), pages);
}
const facts: Fact[] = [];
for (let i = 0; i < 20; i++) {
  const city = places[i],
    file = city + "-museum.docx",
    hours = 22 + random(95),
    rate = 100 + random(300);
  const unit = ["gallery", "theatre", "planetarium", "art studio"][i % 4];
  const paragraphs = [
    city + " museum visitor charter",
    "A booking can be transferred to a different guest without charge. To move a school visit to another date, the organiser must give the " +
      unit +
      " office at least " +
      hours +
      " hours of advance warning.",
    "Evening groups pay " +
      rate +
      " credits for a guided walk. School groups enter free of charge on Wednesdays. Group leaders collect audio guides in the foyer.",
    "Exceptions",
    "If management closes the building, the normal advance warning rule is waived. The organiser can choose any date in the next twelve months.",
  ];
  const document = new Document({
    sections: [
      {
        children: paragraphs.map(
          (text, n) =>
            new Paragraph({
              text,
              heading:
                n === 0
                  ? HeadingLevel.TITLE
                  : n === 3
                    ? HeadingLevel.HEADING_2
                    : undefined,
            }),
        ),
      },
    ],
  });
  await save(file, await Packer.toBuffer(document));
  const fact = { file, needle: city + " museum", value: String(hours) };
  facts.push(fact);
  ask(
    "paraphrase",
    "How many hours ahead must a teacher normally tell " +
      city +
      " museum to reschedule a class trip?",
    [fact],
    i % 5 === 1,
  );
}
for (let i = 0; i < 20; i++) {
  const file = places[i] + "-swim.xlsx",
    book = new Excel.Workbook();
  const target = 12 + random(55);
  for (const season of ["Autumn", "Spring"]) {
    const sheet = book.addWorksheet(season);
    sheet.addRow(["Club", "Swimmer", "Distance (m)", "Time (ms)", "Pool lane"]);
    for (let j = 0; j < 80; j++) {
      const swimmer =
        places[j % 24] +
        " " +
        ["Green", "Russo", "Khan", "Diaz"][Math.floor(j / 24)];
      const time = 22000 + random(39000);
      sheet.addRow([places[i], swimmer, 50, time, 1 + (j % 8)]);
      if (j === target && season === "Spring")
        ask(
          "worksheet",
          "What was the Spring swim time in milliseconds for " +
            swimmer +
            " from the " +
            places[i] +
            " club?",
          [{ file, needle: swimmer, value: String(time) }],
          i % 5 === 2,
        );
    }
    sheet.columns.forEach((col) => (col.width = 24));
  }
  await save(file, Buffer.from(await book.xlsx.writeBuffer()));
}
for (let i = 0; i < 20; i++) {
  const file = places[i] + "-festival.csv",
    rows = ["Event,Ticket block,Capacity,Reserved,Wait list"];
  const target = 10 + random(70);
  for (let j = 0; j < 88; j++) {
    const id = "F" + (301 + i) + "_" + (151 + j),
      capacity = 1100 + random(4800),
      reserved = 300 + random(710);
    rows.push([places[i], id, capacity, reserved, random(36)].join(","));
    if (j === target)
      ask(
        "csv",
        "For ticket block " +
          id.toLowerCase() +
          ", how many places have already been reserved?",
        [{ file, needle: id, value: String(reserved) }],
        i % 5 === 3,
      );
  }
  await save(file, rows.join("\n"));
}
for (let i = 0; i < 24; i++) {
  const city = places[i],
    file = city + "-radio.txt",
    days = 12 + random(70);
  await save(
    file,
    "Community radio | " +
      city +
      "\n\nEditorial record\nLocal programming is retained for " +
      days +
      " days following broadcast. Raw interviews are erased after seven days. Archived sessions require written consent.\n\nThe studio is open to volunteers on alternate Saturdays. For event coverage, contact the station before noon.",
  );
  const fact = { file, needle: "Local programming", value: String(days) };
  if (i < 12)
    ask(
      "two documents",
      "For " +
        city +
        ", give both the hours needed to move a school museum trip and the retention period in days for broadcast programming.",
      [facts[i], fact],
      i % 3 === 0,
    );
  else
    ask(
      "retention",
      "How many days does " +
        city +
        " radio keep local shows on file after they air?",
      [fact],
      i % 3 === 0,
    );
}
await save(
  "Broadcast-archive.txt",
  "National programming is archived for 365 days. This guideline does not apply to any local shows.",
);
await save(
  "Youth-sports.txt",
  "Winter relay times are recorded in seconds. Do not combine these with individual spring or autumn results.",
);
await save(
  "Group-entry.txt",
  "A private tour of an aquarium must be rescheduled at least 90 hours before entry. Museum terms are separate.",
);
await save(
  "Fare-sheet.txt",
  "Daytime bike hire costs 490 cents per hour. Storage on the night transit network is priced separately.",
);
const absent = [
  "What is the contact telephone number of the Durness museum director?",
  "How much is the lost ticket fine for service TX/999999?",
  "Who won the 1984 Olympic marathon?",
  "What is the annual salary of the Ashford radio manager?",
];
for (const question of absent) ask("missing", question, [], true);
assert.equal(manifest.length, 100);
assert.equal(questions.length, 124);
for (const [name, value] of Object.entries({ manifest, questions }))
  await writeFile(name + ".json", JSON.stringify(value, null, 2));
console.log(
  manifest.length,
  questions.length,
  questions.filter((q) => q.live).length,
);
