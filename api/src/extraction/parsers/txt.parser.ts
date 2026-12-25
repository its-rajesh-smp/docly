import type { ExtractedContent } from '../extraction.types.js';

/**
 * Decodes the entire plain text document.
 * @param bytes Original UTF-8 text bytes.
 */
export function parseTxt(bytes: Buffer): ExtractedContent[] {
  return [
    {
      metadata: {},
      blocks: [{ type: 'paragraph', text: bytes.toString('utf8') }],
      tables: [],
      images: [],
    },
  ];
}
