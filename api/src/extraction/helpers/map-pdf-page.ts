import type {
  ParsedPage,
  ExtractedImage as PdfImage,
} from '@llamaindex/liteparse';
import type {
  ExtractedBlock,
  ParsedContent,
  ExtractedTable,
} from '../extraction.types.js';
import { normalizeTable } from '../utils/normalize-table.js';
import { placeImage } from '../utils/place-image.js';

/**
 * Keeps PDF reading order while replacing provider IDs with page-local indices.
 * This lets S3 storage replace bytes with keys without changing the sequence.
 * @param page Text, tables and figure positions from the layout engine.
 * @param originals Embedded images belonging to this page only.
 * @returns Ordered blocks referencing the page's table and image lists.
 */
export function mapPdfPage(
  page: ParsedPage,
  originals: PdfImage[],
): ParsedContent {
  const tables: ExtractedTable[] = [];
  const blocks: ExtractedBlock[] = [];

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
        // The fallback below should only insert images that have no figure block.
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
  if (page.text && !tables.length && !blocks.some((block) => 'text' in block)) {
    blocks.unshift({ type: 'paragraph', text: page.text });
  }

  const content: ParsedContent = {
    metadata: { pageNumber: page.pageNum },
    blocks,
    tables,
    images,
    vectorGraphics: page.vectorGraphics,
  };

  // Some PDFs expose image coordinates without emitting a figure block.
  for (const imageIndex of images.keys()) {
    if (!referenced.has(imageIndex)) {
      placeImage(content, imageIndex);
    }
  }

  return content;
}
