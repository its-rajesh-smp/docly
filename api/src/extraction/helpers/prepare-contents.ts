import type {
  ExtractedContent,
  ParsedContent,
  TextChunk,
} from '../extraction.types.js';
import { chunkText } from '../utils/chunk-text.js';
import { recoverTableHeaders } from './recover-table-headers.js';
import { validateImages } from './validate-images.js';

/**
 * Carries headings across PDF page breaks so figures, tables and text share
 * the same section. Each worksheet starts a new section of its own.
 * @param contents Parsed pages or worksheets in source order.
 * @returns Enriched content with document-wide chunk numbers.
 */
export async function prepareContents(contents: ParsedContent[]) {
  const result: ExtractedContent[] = [];
  const headings: string[] = [];
  let nextChunk = 0;

  for (const content of contents) {
    // Removing invalid images changes block offsets. Finish it before assigning citations.
    await validateImages(content);

    if (content.metadata.sheetName) {
      headings.length = 0;
      headings.push(content.metadata.sheetName);
    }

    const chunks: TextChunk[] = [];

    for (const [index, block] of content.blocks.entries()) {
      if (block.type === 'heading') {
        const depth = Math.max(1, Math.min(6, block.level ?? 1));
        headings.length = depth - 1;
        headings.push(block.text.trim());
      }

      block.headingPath = headings.filter(Boolean);

      if ('text' in block) {
        const parts = chunkText(
          block.text,
          block.headingPath,
          index,
          nextChunk,
        );

        for (const part of parts) {
          chunks.push(part);
        }

        nextChunk += parts.length;
      }
    }

    recoverTableHeaders(content);
    result.push({ ...content, chunks });
  }

  return result;
}
