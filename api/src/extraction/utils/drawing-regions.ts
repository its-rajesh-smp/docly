import { OPS, Util, type PDFPageProxy } from 'unpdf/pdfjs';
import type { Rect } from '../extraction.types.js';
import type { Drawing } from '../pdf.types.js';
import { groupDrawing } from './group-drawing.js';
import { pageBounds } from './page-bounds.js';

/**
 * Finds visible paths that embedded-image extraction cannot see. PDF forms
 * save and restore their own coordinate systems, so replay the transforms
 * before deciding which strokes belong together.
 * @param page PDF.js page with its original drawing instructions.
 * @returns Renderable groups and the individual bounds used by the debug report.
 */
export async function drawingRegions(page: PDFPageProxy) {
  const { fnArray, argsArray } = await page.getOperatorList();
  const viewport = page.getViewport({ scale: 1 });
  const stack: number[][] = [];
  let matrix = viewport.transform;

  const regions: Drawing[] = [];
  const shapes: Rect[] = [];
  const lines: Rect[] = [];

  for (const [index, op] of fnArray.entries()) {
    const args = argsArray[index];

    if (op === OPS.save || op === OPS.paintFormXObjectBegin) {
      stack.push(matrix);

      if (op === OPS.paintFormXObjectBegin && args[0]) {
        matrix = Util.transform(matrix, args[0]);
      }
    } else if (op === OPS.restore || op === OPS.paintFormXObjectEnd) {
      matrix = stack.pop() ?? viewport.transform;
    } else if (op === OPS.transform) {
      matrix = Util.transform(matrix, args);
    }

    if (op !== OPS.constructPath || args[0] === OPS.endPath || !args[2]) {
      continue;
    }

    const box = pageBounds(args[2], matrix);
    const { x, y, width, height } = box;
    const outside =
      x + width < 0 ||
      y + height < 0 ||
      x > viewport.width ||
      y > viewport.height;

    // Page backgrounds would join every unrelated figure into one large image.
    if (outside || width * height > viewport.width * viewport.height * 0.95) {
      continue;
    }

    if (width === 0 || height === 0) {
      lines.push(box);
    } else {
      shapes.push(box);
    }

    groupDrawing(regions, { ...box, indices: [index] });
  }

  // Filter after grouping because individually thin strokes can form a large drawing.
  const drawings = regions.filter(
    (region) => region.width >= 6 && region.height >= 4,
  );

  return { drawings, shapes, lines };
}
