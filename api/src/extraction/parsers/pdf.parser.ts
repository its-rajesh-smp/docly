import {
  LiteParse,
  type ExtractedImage as PdfImage,
} from '@llamaindex/liteparse';
import type { ParsedContent } from '../extraction.types.js';
import { mapPdfPage } from '../helpers/map-pdf-page.js';
import { mergePdfTables } from '../helpers/merge-pdf-tables.js';
import { renderDrawings } from '../helpers/render-drawings.js';

const parser = new LiteParse({
  extractBlocks: true,
  extractImages: true,
  extractVectorGraphics: true,
  ocrEnabled: true,
  ocrLanguage: 'eng',
  quiet: true,
});

/**
 * Reads PDF layout and associates embedded images with their source pages.
 * @param bytes Original PDF bytes.
 * @returns One ordered content record per page, with continued tables joined.
 * @throws If a page cannot be read or rendered.
 */
export async function parsePdf(bytes: Buffer): Promise<ParsedContent[]> {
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

  const contents: ParsedContent[] = [];

  for (const page of result.pages) {
    const originals = pageImages.get(page.pageNum) ?? [];
    const content = mapPdfPage(page, originals);

    // Place drawings first so we never merge across an intervening figure.
    await renderDrawings(parser, bytes, page, content);
    contents.push(content);
  }

  mergePdfTables(contents, result.pages);

  return contents;
}
