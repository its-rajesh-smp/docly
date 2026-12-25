import { extractImages, extractTextItems, getDocumentProxy } from 'unpdf';
import type { ParsedContent } from '../extraction.types.js';
import type { OpenTable } from '../pdf.types.js';
import { mapPdfPage } from '../helpers/map-pdf-page.js';
import { renderDrawings } from '../helpers/render-drawings.js';
import { pageBounds } from '../utils/page-bounds.js';
import { pdfRows } from '../utils/pdf-rows.js';

/**
 * Reads positioned text and original-resolution images independently.
 * Scanned pages remain images because this extractor has no OCR stage.
 * @param bytes Original PDF from the upload.
 * @returns Ordered pages with logical tables on their starting pages.
 * @throws If the PDF cannot be opened or a page cannot be extracted.
 */
export async function parsePdf(bytes: Buffer): Promise<ParsedContent[]> {
  const document = await getDocumentProxy({
    data: new Uint8Array(bytes),
    disableFontFace: true,
  });

  try {
    const { items } = await extractTextItems(document);
    const contents: ParsedContent[] = [];
    let previous: OpenTable | undefined;

    for (let number = 1; number <= document.numPages; number++) {
      const rows = pdfRows(items[number - 1]);
      const { page: content, open } = mapPdfPage(rows, number, previous);
      previous = open;

      const page = await document.getPage(number);
      const viewport = page.getViewport({ scale: 1 });
      const originals = await extractImages(document, number, {
        format: 'png',
      });

      for (const image of originals) {
        const { x, y, width, height } = image.bounds;
        const bounds = pageBounds(
          [x, y, x + width, y + height],
          viewport.transform,
        );

        content.images.push({
          source: 'embedded',
          mimeType: 'image/png',
          bytes: Buffer.from(image.data),
          bounds,
        });
      }

      await renderDrawings(page, content);

      // Preserve the recovery order without guessing which text line owns a figure.
      for (const [imageIndex, image] of content.images.entries()) {
        content.blocks.push({
          type: 'image',
          imageIndex,
          bounds: image.bounds,
        });
      }

      contents.push(content);
      page.cleanup();
    }

    return contents;
  } finally {
    await document.loadingTask.destroy();
  }
}
