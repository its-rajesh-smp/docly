import * as canvas from '@napi-rs/canvas';
import type { PDFPageProxy } from 'unpdf/pdfjs';
import type { ParsedContent } from '../extraction.types.js';
import { drawingRegions } from '../utils/drawing-regions.js';
import { renderDrawing } from '../utils/render-drawing.js';

// Direct page rendering bypasses unpdf's canvas setup. Pattern fills need a
// complete DOMMatrix even when PDF.js has installed a minimal placeholder.
Reflect.set(globalThis, Symbol.for('unpdf.canvasModule'), canvas);

for (const name of ['Path2D', 'DOMMatrix', 'ImageData'] as const) {
  if (name === 'DOMMatrix' || !(name in globalThis)) {
    Object.defineProperty(globalThis, name, {
      value: canvas[name],
      configurable: true,
      writable: true,
    });
  }
}

/**
 * Renders drawings sequentially so only one full canvas is active per page.
 * @param page Original PDF page.
 * @param content Receives vector images after the original embedded images.
 */
export async function renderDrawings(
  page: PDFPageProxy,
  content: ParsedContent,
) {
  const { drawings, shapes, lines } = await drawingRegions(page);
  content.vectorGraphics = { shapes, lines };

  for (const drawing of drawings) {
    const image = await renderDrawing(page, drawing);

    if (image) {
      content.images.push(image);
    }
  }
}
