import type { ExtractedBlock } from '../extraction.types.js';

export const forward = /\bcontinu(?:es|ed)\s+on\s+(?:the\s+)?next\s+page\b/i;
export const continuation =
  /\b(?:table\s*[\w.-]*\s*[(–—:-]?\s*continued|continued\s+from\s+(?:the\s+)?previous\s+page)\b|^\s*\(?continued\)?\s*$/i;
const pageNumber = /^(?:page\s+)?\d+(?:\s+(?:of|\/)\s+\d+)?$/i;

/**
 * Only captions, page numbers and rules may separate two table fragments.
 * @param block A block between the table and the page boundary.
 */
export function boundaryDecoration(block: ExtractedBlock) {
  if (block.type === 'rule') {
    return true;
  }

  return (
    'text' in block &&
    (pageNumber.test(block.text.trim()) ||
      continuation.test(block.text) ||
      forward.test(block.text))
  );
}
