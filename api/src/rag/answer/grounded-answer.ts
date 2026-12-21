import { GROUNDING_PROMPT, OVERVIEW_PROMPT } from '../rag.prompts.js';
import { generate } from '../ingestion/image-caption.js';

function parseArray(raw: string): unknown[] {
  try {
    const data: unknown = JSON.parse(
      raw
        .trim()
        .replace(/^\x60{3}(?:json)?\s*/i, '')
        .replace(/\s*\x60{3}$/, ''),
    );
    return Array.isArray(data) ? data : [];
  } catch {
    return [];
  }
}

// For a single-quarter lookup, reject claims that switch reporting periods.
export function conflictsWithQuarter(question: string, claim: string) {
  const quarter = question.match(/\bQ([1-4])\s*(?:FY\s*)?((?:19|20)\d{2})\b/i);
  if (
    !quarter ||
    /\b(compare|versus|vs|between|from|through)\b/i.test(question)
  )
    return false;
  const years = (text: string) => text.match(/\b(?:19|20)\d{2}\b/g) ?? [];
  const quarters = (text: string) =>
    Array.from(text.matchAll(/\bQ([1-4])\b/gi), (m) => m[1]);
  if (
    new Set(years(question)).size !== 1 ||
    new Set(quarters(question)).size !== 1
  )
    return false;
  return (
    years(claim).some((y) => y !== quarter[2]) ||
    quarters(claim).some((q) => q !== quarter[1])
  );
}
export async function groundedAnswer(
  parts: object[],
  sourceCount: number,
  question: string,
  mode: 'question' | 'summary' = 'question',
  onPartial?: () => void,
) {
  const candidates = parseArray(
    await generate(
      parts,
      'Answer generation',
      mode === 'summary'
        ? GROUNDING_PROMPT + OVERVIEW_PROMPT
        : GROUNDING_PROMPT,
    ),
  );
  const claims = candidates.map((item) => {
    if (
      !item ||
      typeof item !== 'object' ||
      !('claim' in item) ||
      typeof item.claim !== 'string'
    )
      return null;
    if (mode === 'question' && conflictsWithQuarter(question, item.claim))
      return null;
    const ids = Array.from(item.claim.matchAll(/\[(\d+)\]/g), (m) =>
      Number(m[1]),
    );
    return ids.length && ids.every((id) => id >= 1 && id <= sourceCount)
      ? item.claim.trim()
      : null;
  });
  const accepted = claims.filter(Boolean);
  if (!accepted.length) return null;
  if (mode === 'summary') return accepted.join('\n\n');
  const missing = candidates.flatMap((item, i) => {
    if (claims[i]) return [];
    if (
      !item ||
      typeof item !== 'object' ||
      !('topic' in item) ||
      typeof item.topic !== 'string' ||
      !item.topic.trim() ||
      item.topic.length > 100 ||
      !question.toLowerCase().includes(item.topic.trim().toLowerCase()) ||
      /[[\]\r\n]/.test(item.topic)
    )
      return ['part of your question'];
    return [item.topic.trim()];
  });
  if (missing.length) onPartial?.();
  return (
    accepted.join('\n\n') +
    (missing.length
      ? '\n\nI couldn’t verify the following from the retrieved sources: ' +
        missing.join(', ') +
        '.'
      : '')
  );
}
