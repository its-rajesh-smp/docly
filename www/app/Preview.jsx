"use client";
import { useState } from "react";
import { Layers, FileText, ArrowUpRight, BookOpen } from "lucide-react";
const examples = [
  [
    "Water clarity",
    "Which site had the clearest water?",
    "North Cove had the clearest water. Visibility reached 8.2 metres there, compared with 5.6 metres at East Bay.",
    "Water samples.pdf",
    4,
    "Visibility (m) · North Cove 8.2 · East Bay 5.6",
  ],
  [
    "Fieldwork",
    "When did the team visit North Cove?",
    "The team arrived at North Cove at 7:30 am on June 12, just before low tide.",
    "Field notes.pdf",
    2,
    "June 12 · 07:30 · Arrived at North Cove before low tide.",
  ],
  [
    "Survey goals",
    "Why were these sites selected?",
    "The researchers wanted to compare a sheltered cove with an exposed bay.",
    "Survey brief.pdf",
    1,
    "Compare water clarity at two sites with different levels of exposure to waves.",
  ],
];
export default function Preview() {
  const [index, choose] = useState(0);
  const [, question, answer, file, page, excerpt] = examples[index];
  return (
    <figure aria-label="Interactive sample folder chat">
      <figcaption>Try a sample question</figcaption>
      <div className="tabs">
        {examples.map(([label], i) => (
          <button
            key={label}
            aria-pressed={index === i}
            onClick={() => choose(i)}
          >
            {label}
          </button>
        ))}
      </div>
      <div className="window">
        <header>
          <Layers size={20} /> Docly <span>/</span> Coastal survey
        </header>
        <div className="columns">
          <div className="files">
            <strong>Documents</strong>
            {examples.map((row, i) => (
              <div key={row[3]} className={index === i ? "selected" : ""}>
                <FileText size={17} />
                {row[3]}
              </div>
            ))}
          </div>
          <div className="chat" aria-live="polite" key={index}>
            <strong>Chat with files</strong>
            <p className="question">{question}</p>
            <p>{answer}</p>
            <details className="source">
              <summary>
                <BookOpen size={16} />
                {file} · p. {page}
                <ArrowUpRight size={15} />
              </summary>
              <p>{excerpt}</p>
            </details>
          </div>
        </div>
      </div>
    </figure>
  );
}
