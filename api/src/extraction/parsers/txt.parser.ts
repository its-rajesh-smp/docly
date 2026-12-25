import type { ParsedContent } from '../extraction.types.js';

/**
 * Preserves literal text and line breaks so plain text with hash symbols
 * is never accidentally split into Markdown sections.
 * @param bytes Original UTF-8 file.
 */
export function parseTxt(bytes: Buffer): ParsedContent[] {
  return [
    {
      metadata: {},
      blocks: [{ type: 'paragraph', text: bytes.toString('utf8') }],
      tables: [],
      images: [],
    },
  ];
}
