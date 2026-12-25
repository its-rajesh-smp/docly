import {
  LiteParse,
  type ExtractedImage as PdfImage,
} from '@llamaindex/liteparse';
import type {
  ExtractedBlock,
  ExtractedContent,
  ExtractedTable,
} from '../extraction.types.js';
import { mergePdfTables } from '../helpers/merge-pdf-tables.js';
import { normalizeTable } from '../utils/normalize-table.js';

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

  // Missing pages would leave gaps in the document that later searches cannot detect.
  if (result.pages.length !== result.totalPages || result.pageErrors.length) {
    throw new Error('Incomplete PDF extraction');
  }

  // LiteParse returns one image list for the whole PDF. Group it once to avoid
  // scanning every image again for each page.
  const pageImages = new Map<number, PdfImage[]>();

  for (const image of result.images) {
    const images = pageImages.get(image.page) ?? [];
    images.push(image);
    pageImages.set(image.page, images);
  }

  const contents = result.pages.map<ExtractedContent>((page) => {
    const tables: ExtractedTable[] = [];
    const blocks: ExtractedBlock[] = [];

    const originals = pageImages.get(page.pageNum) ?? [];

    // Figures refer to LiteParse IDs, while our blocks index the current page's images.
    const indices = new Map(originals.map((image, i) => [image.id, i]));
    const referenced = new Set<number>();

    const images = originals.map(({ bytes, format, bbox }) => ({
      bytes,
      mimeType: 'image/' + (format === 'jpg' ? 'jpeg' : format),
      bounds: bbox,
    }));

    // Keep LiteParse's reading order so captions stay beside their tables and figures.
    for (const block of page.blocks ?? []) {
      const { kind: type, bbox: bounds, level, marker } = block;

      if (type === 'table' || type === 'merged_table') {
        // Regular tables can supply a separate header. Merged tables already
        // include their header rows in the grid.
        const header = block.header?.length ? [block.header] : [];
        const rows = [...header, ...(block.rows ?? [])];

        // Capture the next index before insertion so the block can point to the grid.
        blocks.push({ type: 'table', tableIndex: tables.length, bounds });
        tables.push(
          normalizeTable(rows, {
            headerRows: block.headerRows ?? header.length,
            bounds,
            compact: type === 'merged_table',
          }),
        );
      } else if (type === 'figure') {
        const imageIndex = block.id ? indices.get(block.id) : undefined;

        if (imageIndex !== undefined) {
          // The fallback below should only append images that have no figure block.
          referenced.add(imageIndex);
          blocks.push({
            type: 'image',
            imageIndex,
            bounds: bounds ?? images[imageIndex].bounds,
          });
        }
      } else if (type === 'rule') {
        blocks.push({ type, bounds });
      } else {
        // Code and fallback grids use line breaks to preserve their layout.
        const text = block.text ?? block.lines?.join('\n');

        if (!text) {
          continue;
        }

        if (type === 'heading') {
          blocks.push({ type, text, level, bounds });
        } else if (type === 'list_item') {
          blocks.push({ type, text, level, marker, bounds });
        } else {
          blocks.push({ type, text, bounds });
        }
      }
    }

    // Raw page text can repeat table cells and prose. Use it only when the
    // layout parser recovered neither.
    if (
      page.text &&
      !tables.length &&
      !blocks.some((block) => 'text' in block)
    ) {
      blocks.unshift({ type: 'paragraph', text: page.text });
    }

    // Without a matching figure we don't know the image's reading position.
    // Append it so the report still includes it without interrupting known content.
    for (const [imageIndex, image] of images.entries()) {
      if (!referenced.has(imageIndex)) {
        blocks.push({ type: 'image', imageIndex, bounds: image.bounds });
      }
    }

    return {
      metadata: { pageNumber: page.pageNum },
      blocks,
      tables,
      images,
      vectorGraphics: page.vectorGraphics,
    };
  });

  mergePdfTables(contents, result.pages);

  return contents;
}
