import type { ExtractedBlock, ParsedContent } from '../extraction.types.js';

/**
 * Decodes the entire plain text document.
 * @param bytes Original UTF-8 text bytes.
 */
export function parseTxt(bytes: Buffer): ParsedContent[] {
  // Only explicit heading markers establish sections in unformatted text.
  const blocks: ExtractedBlock[] = [];
  const lines = bytes
    .toString('utf8')
    .replace(/^\uFEFF/, '')
    .split(/\r?\n/);
  let paragraph: string[] = [];

  for (const line of lines) {
    const heading = line.match(/^(#{1,6})\s+(.+)/);

    if (!heading) {
      paragraph.push(line);
      continue;
    }

    if (paragraph.join('\n').trim()) {
      blocks.push({ type: 'paragraph', text: paragraph.join('\n') });
    }

    blocks.push({
      type: 'heading',
      level: heading[1].length,
      text: heading[2].trim(),
    });
    paragraph = [];
  }

  if (paragraph.join('\n').trim()) {
    blocks.push({ type: 'paragraph', text: paragraph.join('\n') });
  }

  return [
    {
      metadata: {},
      blocks,
      tables: [],
      images: [],
    },
  ];
}
