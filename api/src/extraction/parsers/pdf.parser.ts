import { LiteParse } from '@llamaindex/liteparse';
import type { ExtractedContent, ExtractedTable } from '../extraction.types.js';

const parser = new LiteParse({
  extractBlocks: true,
  extractImages: true,
  extractVectorGraphics: true,
  ocrEnabled: true,
  quiet: true,
});

/**
 * Reads PDF layout and associates embedded images with their source pages.
 * @param bytes Original PDF bytes.
 */
export async function parsePdf(bytes: Buffer): Promise<ExtractedContent[]> {
  const result = await parser.parse(bytes);

  if (result.pages.length !== result.totalPages || result.pageErrors.length) {
    throw new Error('Incomplete PDF extraction');
  }

  const contents = result.pages.map<ExtractedContent>((page) => {
    const tables: ExtractedTable[] = [];
    const prose: string[] = [];

    for (const block of page.blocks ?? []) {
      if (block.kind === 'table' || block.kind === 'merged_table') {
        const header = block.header?.length ? [block.header] : [];
        const rows = [...header, ...(block.rows ?? [])];

        tables.push({
          rows: rows.map((row) => row.map((cell) => cell.text)),
          headerRows: block.headerRows ?? header.length,
          bounds: block.bbox,
        });
      } else if (block.text) {
        prose.push(block.text);
      } else if (block.lines) {
        prose.push(block.lines.join('\n'));
      }
    }

    return {
      metadata: { pageNumber: page.pageNum },
      text: prose.length || tables.length ? prose.join('\n') : page.text,
      tables,
      images: [],
      vectorGraphics: page.vectorGraphics,
    };
  });

  for (const image of result.images) {
    const format = image.format === 'jpg' ? 'jpeg' : image.format;

    contents[image.page - 1].images.push({
      bytes: image.bytes,
      mimeType: 'image/' + format,
      bounds: image.bbox,
    });
  }

  return contents;
}
