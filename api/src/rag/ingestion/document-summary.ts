import { DOCUMENT_SUMMARY_PROMPT } from '../rag.prompts.js';
import type { DocumentPart } from '../rag.types.js';
import { groundedAnswer } from '../answer/grounded-answer.js';

const question = DOCUMENT_SUMMARY_PROMPT;

export async function buildDocumentSummary(parts: DocumentPart[]) {
  const sections = parts.filter((part) => part.content.trim());
  if (!sections.length) return null;
  // Sample across the whole document, including its first and last sections.
  const selected =
    sections.length <= 64
      ? sections
      : Array.from(
          { length: 64 },
          (_, i) => sections[Math.round((i * (sections.length - 1)) / 63)],
        );
  const evidence: object[] = [{ text: JSON.stringify({ question }) }];
  for (const { kind, content } of selected) {
    evidence.push({ text: kind }, { text: content.slice(0, 4000) });
  }
  return groundedAnswer(evidence, question, 'summary');
}
