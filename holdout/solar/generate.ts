import { writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
const sites = [
  "Cedar",
  "Juniper",
  "Maple",
  "Alder",
  "Willow",
  "Birch",
  "Hazel",
  "Elm",
  "Ash",
  "Pine",
  "Spruce",
  "Larch",
];
const energy = [451, 326, 592, 483, 527, 362, 416, 551, 379, 604, 498, 387];
const idle = [17, 29, 12, 36, 23, 19, 41, 15, 33, 26, 14, 38];
const manifest = sites.map((site, i) => {
  const b = Buffer.from(
    "Solar field inspection — " +
      site +
      " station. April production: " +
      energy[i] +
      " MWh. March production: " +
      (energy[i] + 21) +
      " MWh. April outage: " +
      idle[i] +
      " minutes. Sector: " +
      (i % 2 ? "East" : "West") +
      ".",
  );
  const name = "station-" + site + ".txt";
  writeFileSync("files/" + name, b);
  return {
    name,
    group: "main",
    contentType: "text/plain",
    size: b.length,
    sha256: createHash("sha256").update(b).digest("hex"),
  };
});
const cases = [
  ["How much electricity did Cedar produce in April?", 451],
  ["How long was the outage at Juniper?", 29],
  ["What was March production for Maple?", 613],
  ["¿Cuántos minutos estuvo inactiva la estación Alder en abril?", 36],
  ["Willow स्टेशन का अप्रैल उत्पादन कितना था?", 527],
  ["Combien de minutes de panne pour Birch en avril ?", 19],
  ["What sector is Hazel in?", "West"],
  ["Give me the previous month production listed for Elm before April.", 572],
  ["Wie viele Minuten Ausfall hatte Ash im April?", 33],
  ["What was the April output of Pine in MWh?", 604],
  ["What is the name of the manager of Spruce?", "missing"],
  ["What was the cost of repairs at Larch?", "missing"],
  ["List April production for every solar field.", energy],
  ["Give the April outage minutes for each station.", idle],
  ["Which site generated the least power in April?", "Juniper"],
  ["Who had the longest downtime?", "Hazel"],
  [
    "How many fields produced more than 500 MWh in April?",
    energy.filter((n) => n > 500).length,
  ],
  [
    "What is the combined April output across all stations?",
    energy.reduce((a, b) => a + b),
  ],
  ["Compare Cedar and Larch April production.", [451, 387]],
  ["How many more minutes of outage did Hazel have than Maple?", 29],
  [
    "Welche Stationen hatten weniger als 16 Minuten Ausfall?",
    ["Maple", "Elm", "Spruce"],
  ],
  [
    "Enumera la producción de abril de todas las estaciones del sector este.",
    energy.filter((_, i) => i % 2),
  ],
  ["सभी स्टेशनों में अप्रैल में सबसे अधिक उत्पादन किसने किया?", "Pine"],
  [
    "Show the difference between total March and April production for the entire fleet.",
    252,
  ],
].map(([question, expected], i) => ({
  question,
  expected,
  full: i >= 12,
  sources:
    i < 10
      ? [sites[i]]
      : i < 12
        ? []
        : i === 18
          ? ["Cedar", "Larch"]
          : i === 19
            ? ["Hazel", "Maple"]
            : sites,
}));
for (const [name, data] of Object.entries({ manifest, cases }))
  writeFileSync(name + ".json", JSON.stringify(data, null, 2));
