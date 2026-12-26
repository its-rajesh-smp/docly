"use client";
import { useState } from "react";
import { Layers, FileText } from "lucide-react";

const folders = [
  {
    name: "Coastal survey",
    files: [
      ["Field notes.pdf", "2.4 MB"],
      ["Water samples.csv", "84 KB"],
      ["Survey brief.docx", "165 KB"],
    ],
  },
  {
    name: "Field trips",
    files: [
      ["Travel plan.pdf", "1.8 MB"],
      ["Packing list.txt", "6 KB"],
      ["Expenses.xlsx", "245 KB"],
    ],
  },
  {
    name: "Reports",
    files: [
      ["North Cove.pdf", "3.2 MB"],
      ["East Bay.pdf", "2.9 MB"],
      ["Annual review.docx", "450 KB"],
    ],
  },
];

export default function Preview() {
  const [folder, selectFolder] = useState(folders[0]);
  return (
    <figure aria-label="Sample file workspace">
      <figcaption>Explore sample folders</figcaption>
      <div className="tabs">
        {folders.map((item) => (
          <button
            key={item.name}
            aria-pressed={folder === item}
            onClick={() => selectFolder(item)}
          >
            {item.name}
          </button>
        ))}
      </div>
      <div className="window" aria-live="polite">
        <header>
          <Layers size={20} /> Docly <span>/</span> {folder.name}
        </header>
        <table>
          <thead>
            <tr>
              <th>File</th>
              <th>Size</th>
            </tr>
          </thead>
          <tbody>
            {folder.files.map(([name, size]) => (
              <tr key={name}>
                <td>
                  <FileText size={17} />
                  {name}
                </td>
                <td>{size}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </figure>
  );
}
