import { createCanvas } from '@napi-rs/canvas';
import { OPS, type PDFPageProxy } from 'unpdf/pdfjs';
import type { Drawing } from '../pdf.types.js';
import type { ExtractedImage } from '../extraction.types.js';

const skip = new Set(
  Object.entries(OPS)
    .filter(([name]) => /showText|showSpacedText|^paint.*Image/i.test(name))
    .map(([, op]) => Number(op)),
);

/**
 * Replays only this drawing's paths. Text and raster images are already
 * extracted separately and would obscure the isolated drawing.
 * @param page Source page with the original PDF operators.
 * @param drawing Group of related paths and their visible bounds.
 * @returns A PNG with page coordinates, or undefined for blank output.
 */
export async function renderDrawing(
  page: PDFPageProxy,
  drawing: Drawing,
): Promise<ExtractedImage | undefined> {
  const { indices, ...bounds } = drawing;
  const { x, y, width, height } = bounds;
  const selected = new Set(indices);

  // Limit large diagrams to 1800 pixels and leave room for edge strokes.
  const scale = Math.min(8, 1800 / Math.max(width, height));
  const padding = 8;
  const canvas = createCanvas(
    Math.ceil(width * scale) + 2 * padding,
    Math.ceil(height * scale) + 2 * padding,
  );
  const ctx = canvas.getContext('2d');

  await page.render({
    canvas: null,
    canvasContext: ctx as unknown as CanvasRenderingContext2D,
    viewport: page.getViewport({
      scale,
      offsetX: padding - x * scale,
      offsetY: padding - y * scale,
    }),
    operationsFilter: (index, list) => {
      const op = list.fnArray[index];

      if (op === OPS.constructPath) {
        // End-path operations can apply clipping even when no paint is visible.
        return selected.has(index) || list.argsArray[index][0] === OPS.endPath;
      }

      return !skip.has(op);
    },
  }).promise;

  const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height).data;

  if (!pixels.some((value) => value < 245)) {
    return;
  }

  return {
    source: 'vector',
    mimeType: 'image/png',
    bytes: canvas.toBuffer('image/png'),
    bounds,
  };
}
