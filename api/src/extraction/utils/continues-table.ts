import type { OpenTable, PdfRow } from '../pdf.types.js';
import { alignedColumns } from './aligned-columns.js';
import { numericCell, pdfHeader } from './pdf-header.js';

/**
 * Checks column geometry and value types across a page break. A different
 * header starts a new table even when both grids use the same layout.
 * @param open Last table on the preceding page.
 * @param rows First candidate group on the new page.
 * @returns Rows to append without a repeated heading, or undefined for a new table.
 */
export function continuesTable(open: OpenTable, rows: PdfRow[]) {
  const first = rows[0];

  if (first.length < 2 || !alignedColumns(open.last, first)) {
    return;
  }

  const repeated =
    open.table.headerRows > 0 &&
    first.every((cell, i) => cell.text === open.first[i].text);

  if (!repeated && pdfHeader(rows)) {
    return;
  }

  const body = repeated ? rows.slice(1) : rows;
  const matches = body[0]?.every(
    (cell, i) =>
      numericCell.test(cell.text) === numericCell.test(open.last[i].text),
  );

  return matches ? body : undefined;
}
