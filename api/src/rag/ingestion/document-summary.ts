import { DOCUMENT_SUMMARY_PROMPT } from '../rag.prompts.js';
import { z } from 'zod';
import type { DocumentPart } from '../rag.types.js';
import { groundedAnswer } from '../answer/grounded-answer.js';

export const summaryCitations = z.array(
  z.object({
    id: z.number().int().positive(),
    position: z.number().int().nonnegative(),
    kind: z.enum(['text', 'image', 'table']),
    pageNumber: z.number().int().nullable(),
  }),
);

const question = DOCUMENT_SUMMARY_PROMPT;

export async function buildDocumentSummary(parts: DocumentPart[]) {
  const sections = parts
    .map((part, position) => ({ ...part, position }))
    .filter((part) => part.content.trim());
  if (!sections.length) return null;
  // Keep the original embedding positions even when sampling large documents.
  const selected =
    sections.length <= 64
      ? sections
      : Array.from(
          { length: 64 },
          (_, i) => sections[Math.round((i * (sections.length - 1)) / 63)],
        );
  const evidence: object[] = [{ text: JSON.stringify({ question }) }];
  const sources = selected.map(
    ({ kind, position, content, metadata }, index) => {
      const id = index + 1;
      const page = 'pageNumber' in metadata ? metadata.pageNumber : undefined;
      const first = 'firstPage' in metadata ? metadata.firstPage : undefined;
      evidence.push(
        { text: 'Source [' + id + '] (' + kind + ')' },
        { text: content.slice(0, 4000) },
      );
      return { id, position, kind, pageNumber: page ?? first ?? null };
    },
  );
  const answer = await groundedAnswer(
    evidence,
    sources.length,
    question,
    'summary',
  );
  if (!answer) return null;
  const citations = summaryCitations.parse(
    sources.filter((source) => answer.includes('[' + source.id + ']')),
  );
  return { answer, citations };
}
