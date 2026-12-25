import type { PdfRow } from '../pdf.types.js';

export const numericCell = /^[(+\u2212-]?\s*[$\u20ac\u00a3]?\s*\d/;

/**
 * Protects the first data row of unlabeled tables. Only a textual row over
 * a consistently numeric column provides evidence of a header.
 * @param rows Consecutive rows with aligned columns.
 */
export function pdfHeader([first, ...body]: PdfRow[]) {
  if (!body.length || first.some((cell) => numericCell.test(cell.text))) {
    return false;
  }

  return first.some((_, i) =>
    body.every((row) => numericCell.test(row[i].text)),
  );
}
