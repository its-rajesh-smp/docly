import type { Drawing } from '../pdf.types.js';

/**
 * Groups nearby strokes so a drawing is uploaded once instead of as
 * hundreds of disconnected line segments. A new stroke can bridge two groups.
 * @param regions Accumulated drawing bounds in PDF points.
 * @param box Next visible path or stroke.
 */
export function groupDrawing(regions: Drawing[], box: Drawing) {
  let { x, y } = box;
  let right = x + box.width;
  let bottom = y + box.height;
  const gap = 5;

  for (let i = regions.length - 1; i >= 0; i--) {
    const other = regions[i];
    const farX = other.x > right + gap || other.x + other.width < x - gap;
    const farY = other.y > bottom + gap || other.y + other.height < y - gap;

    if (farX || farY) {
      continue;
    }

    x = Math.min(x, other.x);
    y = Math.min(y, other.y);
    right = Math.max(right, other.x + other.width);
    bottom = Math.max(bottom, other.y + other.height);
    for (const index of other.indices) {
      box.indices.push(index);
    }

    regions.splice(i, 1);
  }

  regions.push({
    indices: box.indices,
    x,
    y,
    width: right - x,
    height: bottom - y,
  });
}
