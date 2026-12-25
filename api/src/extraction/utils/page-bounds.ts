import type { Rect } from '../extraction.types.js';

/**
 * Converts a PDF rectangle to top-left page coordinates. Rotated or reflected
 * paths may reverse the edges, so each axis needs its own minimum and maximum.
 * @param edges Left, bottom, right and top in local PDF space.
 * @param matrix Current transformation including page rotation and nested forms.
 */
export function pageBounds(edges: number[], matrix: number[]): Rect {
  const [left, bottom, right, top] = edges;
  const [a, b, c, d, tx, ty] = matrix;

  const x = tx + Math.min(a * left, a * right) + Math.min(c * bottom, c * top);
  const y = ty + Math.min(b * left, b * right) + Math.min(d * bottom, d * top);
  const maxX =
    tx + Math.max(a * left, a * right) + Math.max(c * bottom, c * top);
  const maxY =
    ty + Math.max(b * left, b * right) + Math.max(d * bottom, d * top);

  return { x, y, width: maxX - x, height: maxY - y };
}
