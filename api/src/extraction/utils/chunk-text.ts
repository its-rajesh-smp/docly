import type { TextChunk } from '../extraction.types.js';

const size = 1500;
const overlap = 150;

/**
 * Repeats the end of each window so a fact spanning the cut stays searchable.
 * Iterate by Unicode code point to keep surrogate pairs together.
 * @param text One prose, heading, list or code block, never a table or image.
 * @param headingPath Active section titles from the document root.
 * @param blockIndex Local position for locating the original text.
 * @param firstIndex Next document-wide chunk number.
 */
export function chunkText(
  text: string,
  headingPath: string[],
  blockIndex: number,
  firstIndex: number,
) {
  const chunks: TextChunk[] = [];
  let window: string[] = [];

  for (const char of text.trim()) {
    if (window.length === size) {
      chunks.push({
        text: window.join(''),
        headingPath,
        blockIndex,
        chunkIndex: firstIndex + chunks.length,
      });
      window = window.slice(-overlap);
    }

    window.push(char);
  }

  if (window.length) {
    chunks.push({
      text: window.join(''),
      headingPath,
      blockIndex,
      chunkIndex: firstIndex + chunks.length,
    });
  }

  return chunks;
}
