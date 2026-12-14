import sharp from "sharp";
import PDF from "pdfkit";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
mkdirSync("files", { recursive: true });
const lines = [
  [
    "es",
    "La estación de reciclaje de Granada procesó # botellas.",
    "¿Cuántas botellas procesó la estación de Granada?",
    "How many bottles were processed in Granada?",
  ],
  [
    "hi",
    "जयपुर पुस्तकालय ने # नई किताबें खरीदीं।",
    "जयपुर पुस्तकालय ने कितनी नई किताबें खरीदीं?",
    "How many new books did the Jaipur library buy?",
  ],
  [
    "ja",
    "京都の劇場は切符を#枚販売しました。",
    "京都の劇場は切符を何枚販売しましたか？",
    "How many tickets did the Kyoto theater sell?",
  ],
  [
    "ar",
    "زرعت بلدية مسقط # شجرة زيتون.",
    "كم شجرة زيتون زرعت بلدية مسقط؟",
    "How many olive trees did Muscat municipality plant?",
  ],
  [
    "fr",
    "Le refuge de Nantes a accueilli # chats.",
    "Combien de chats le refuge de Nantes a-t-il accueillis ?",
    "How many cats did the Nantes shelter take in?",
  ],
  [
    "de",
    "Die Bremer Werft reparierte # Boote.",
    "Wie viele Boote reparierte die Bremer Werft?",
    "How many boats did the Bremen shipyard repair?",
  ],
  [
    "bn",
    "ঢাকার জাদুঘরে # জন দর্শক এসেছিলেন।",
    "ঢাকার জাদুঘরে কতজন দর্শক এসেছিলেন?",
    "How many visitors came to the Dhaka museum?",
  ],
  [
    "zh",
    "成都动物园收到#公斤竹子。",
    "成都动物园收到了多少公斤竹子？",
    "How many kilograms of bamboo did Chengdu zoo receive?",
  ],
  [
    "pt",
    "O mercado de Porto vendeu # melões.",
    "Quantos melões o mercado de Porto vendeu?",
    "How many melons were sold at the Porto market?",
  ],
  [
    "ru",
    "В Казани открыли # новых кафе.",
    "Сколько новых кафе открыли в Казани?",
    "How many new cafes opened in Kazan?",
  ],
];
const manifest: any[] = [],
  questions: any[] = [];
function add(name: string, b: Buffer, group = "main") {
  writeFileSync("files/" + name, b);
  manifest.push({
    name,
    group,
    size: b.length,
    sha256: createHash("sha256").update(b).digest("hex"),
    contentType: name.endsWith(".pdf") ? "application/pdf" : "text/plain",
  });
}
for (let i = 0; i < 90; i++) {
  const [lang, line, local, en] = lines[i % 10],
    value = String(1317 + i * 73),
    name = "record-" + i + ".txt";
  add(
    name,
    Buffer.from(
      (i < 10
        ? line
        : line.replace(
            /Granada|जयपुर|京都|مسقط|Nantes|Bremer|ঢাকার|成都|Porto|Казани/g,
            "Nova-" + i,
          )
      ).replace("#", value),
    ),
  );
  if (i < 10)
    for (const question of [local, en])
      questions.push({
        category: question === en ? "English" : lang,
        question,
        facts: [{ file: name, value, needle: value }],
      });
}
for (let i = 0; i < 10; i++) {
  const img =
    i === 0
      ? readFileSync("digits.png")
      : i === 1
        ? readFileSync("eurotext.png")
        : await sharp(
            Buffer.from(
              '<svg width="1500" height="340" xmlns="http://www.w3.org/2000/svg"><rect width="100%" height="100%" fill="#fffbea"/><text x="750" y="180" text-anchor="middle" font-size="46" font-family="' +
                (i === 2 ? "Ink Free" : "Arial") +
                '">' +
                lines[[0, 0, 0, 1, 3, 4, 5, 6, 8, 9][i]][1].replace(
                  "#",
                  String(9400 + i),
                ) +
                "</text></svg>",
            ),
          )
            .rotate(4, { background: "#555" })
            .blur(1)
            .jpeg({ quality: 60 })
            .toBuffer();
  const pdf = new PDF(),
    parts: Buffer[] = [];
  pdf.on("data", (b) => parts.push(b));
  const done = new Promise<void>((r) => pdf.on("end", r));
  pdf.image(img, 30, 50, { width: 540 });
  pdf.end();
  await done;
  add("scan-" + i + ".pdf", Buffer.concat(parts), "scan");
}
for (const question of [
  "How many planes landed in Lima?",
  "What was the Jaipur library budget?",
])
  questions.push({ category: "missing", question, facts: [] });
writeFileSync("manifest.json", JSON.stringify(manifest, null, 2));
writeFileSync("questions.json", JSON.stringify(questions, null, 2));
