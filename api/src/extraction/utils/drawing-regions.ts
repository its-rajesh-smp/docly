import type { ParsedPage, Rect } from '@llamaindex/liteparse';
import { groupDrawing } from './group-drawing.js';

/**
 * Excludes page backgrounds, isolated rules and table borders because
 * they otherwise produce a second image of the extracted text or table.
 * @param page Original layout before table fragments are merged.
 * @returns Candidate figure rectangles in top-left PDF coordinates.
 */
export function drawingRegions(page: ParsedPage) {
  const regions: Rect[] = [];
  const graphics = page.vectorGraphics;

  if (!graphics) {
    return regions;
  }

  const pageArea = page.width * page.height;
  const tables = page.blocks?.filter((block) => block.rows) ?? [];

  for (const shape of graphics.shapes) {
    const box = shape.bbox;

    if (
      (shape.fill || shape.stroke) &&
      box.width * box.height < pageArea * 0.95
    ) {
      groupDrawing(regions, box);
    }
  }

  for (const line of graphics.lines) {
    // Filled rectangles are already represented in shapes.
    if (!line.stroke) {
      continue;
    }

    groupDrawing(regions, {
      x: Math.min(line.x1, line.x2),
      y: Math.min(line.y1, line.y2),
      width: Math.abs(line.x2 - line.x1),
      height: Math.abs(line.y2 - line.y1),
    });
  }

  return regions.filter(({ x, y, width, height }) => {
    if (width < 6 || height < 4 || width * height >= pageArea * 0.95) {
      return false;
    }

    if (
      x >= page.width ||
      y >= page.height ||
      x + width <= 0 ||
      y + height <= 0
    ) {
      return false;
    }

    return !tables.some(({ bbox }) => {
      if (!bbox) {
        return false;
      }

      const centerX = x + width / 2;
      const centerY = y + height / 2;

      return (
        centerX >= bbox.x &&
        centerX <= bbox.x + bbox.width &&
        centerY >= bbox.y &&
        centerY <= bbox.y + bbox.height
      );
    });
  });
}
