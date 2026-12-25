import type { PdfRow } from '../pdf.types.js';

/**
 * Accepts either edge so right-aligned numbers and left-aligned labels
 * can belong to the same grid despite different text widths.
 * @param first Reference row with PDF point coordinates.
 * @param next Candidate row on this or the following page.
 */
export function alignedColumns(first: PdfRow, next: PdfRow) {
  return (
    first.length === next.length &&
    first.every(
      (cell, i) =>
        Math.abs(cell.x - next[i].x) < 6 ||
        Math.abs(cell.right - next[i].right) < 6,
    )
  );
}
