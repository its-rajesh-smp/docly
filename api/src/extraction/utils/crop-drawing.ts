import { createCanvas, type Image } from '@napi-rs/canvas';
import type { ParsedPage, Rect } from '@llamaindex/liteparse';

/**
 * Crops the actual rendered page to retain chart labels and curved paths
 * that cannot be reconstructed from bounding rectangles alone.
 * @param raster Decoded PDF page at the renderer's resolution.
 * @param page Layout dimensions in PDF points.
 * @param box Grouped drawing bounds before padding.
 * @returns PNG and source coordinates, or undefined for blank crops.
 */
export function cropDrawing(raster: Image, page: ParsedPage, box: Rect) {
  const x = Math.max(0, box.x - 2);
  const y = Math.max(0, box.y - 2);
  const width = Math.min(page.width, box.x + box.width + 2) - x;
  const height = Math.min(page.height, box.y + box.height + 2) - y;

  const scaleX = raster.width / page.width;
  const scaleY = raster.height / page.height;
  const scale = Math.min(scaleX, scaleY, 1800 / Math.max(width, height));
  const canvas = createCanvas(
    Math.ceil(width * scale),
    Math.ceil(height * scale),
  );
  const ctx = canvas.getContext('2d');

  ctx.drawImage(
    raster,
    x * scaleX,
    y * scaleY,
    width * scaleX,
    height * scaleY,
    0,
    0,
    canvas.width,
    canvas.height,
  );

  const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height).data;

  for (let i = 0; i < pixels.length; i += 4) {
    const visible =
      pixels[i + 3] > 0 &&
      Math.min(pixels[i], pixels[i + 1], pixels[i + 2]) < 245;

    if (visible) {
      return {
        bytes: canvas.toBuffer('image/png'),
        bounds: { x, y, width, height },
      };
    }
  }
}
