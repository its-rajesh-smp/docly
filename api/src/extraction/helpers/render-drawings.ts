import type { LiteParse, ParsedPage } from '@llamaindex/liteparse';
import { loadImage } from '@napi-rs/canvas';
import type { ParsedContent } from '../extraction.types.js';
import { drawingRegions } from '../utils/drawing-regions.js';
import { cropDrawing } from '../utils/crop-drawing.js';
import { placeImage } from '../utils/place-image.js';

/**
 * Renders only pages with likely drawings, one at a time to bound memory.
 * @param parser Local PDF renderer sharing the parser's page coordinates.
 * @param bytes Original PDF, needed to render paths rather than their boxes.
 * @param page Layout and drawing primitives for this page.
 * @param content Destination for the ordered image blocks.
 * @throws If the PDF renderer cannot produce the requested page.
 */
export async function renderDrawings(
  parser: LiteParse,
  bytes: Buffer,
  page: ParsedPage,
  content: ParsedContent,
) {
  const regions = drawingRegions(page);

  if (!regions.length) {
    return;
  }

  const [shot] = await parser.screenshot(bytes, [page.pageNum]);

  if (!shot || shot.pageNum !== page.pageNum) {
    throw new Error('Missing PDF drawing page');
  }

  if (shot.isSolidFill) {
    return;
  }

  const raster = await loadImage(shot.imageBuffer);

  for (const region of regions) {
    const crop = cropDrawing(raster, page, region);

    if (crop) {
      content.images.push({ ...crop, mimeType: 'image/png', source: 'vector' });
      placeImage(content, content.images.length - 1);
    }
  }
}
