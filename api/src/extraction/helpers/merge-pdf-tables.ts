import type { ParsedContent } from '../extraction.types.js';
import type { OpenTable, PdfRow } from '../pdf.types.js';
import { continuesTable } from '../utils/continues-table.js';

/**
 * Appends matching fragments to the first page's table while retaining a
 * physical page reference for each range of rows and a single debug grid.
 * @param open Table carried over from the preceding page.
 * @param rows Candidate fragment, possibly with a repeated heading.
 * @param page Destination for the continuation marker.
 * @param pageNumber Physical page containing the fragment.
 * @returns Whether the candidate was consumed.
 */
export function mergePdfTables(
  open: OpenTable,
  rows: PdfRow[],
  page: ParsedContent,
  pageNumber: number,
) {
  const body = continuesTable(open, rows);

  if (!body) {
    return false;
  }

  const { table } = open;
  const offset = table.rows.length;

  table.sources ??= [
    { pageNumber: open.pageNumber, rowOffset: 0, rowCount: offset },
  ];
  table.sources.push({ pageNumber, rowOffset: offset, rowCount: body.length });

  for (const row of body) {
    table.rows.push(row.map((cell) => cell.text));
  }

  open.last = body[body.length - 1];
  page.blocks.push({
    type: 'table_continuation',
    sourcePage: open.pageNumber,
    sourceTableIndex: open.tableIndex,
  });

  return true;
}
