import type { ExtractedTable } from '../extraction.types.js';

/**
 * Appends only data rows and adjusts merged cell coordinates to the logical grid.
 * @param table First fragment, updated in place.
 * @param fragment Next physical table.
 * @param sourcePage Page where the table started.
 * @param pageNumber Page containing this fragment.
 * @param skip Number of repeated headings left in the fragment's data.
 */
export function appendFragment(
  table: ExtractedTable,
  fragment: ExtractedTable,
  sourcePage: number,
  pageNumber: number,
  skip: number,
) {
  const offset = table.rows.length;
  const count = fragment.rows.length - skip;

  table.sources ??= [
    {
      pageNumber: sourcePage,
      rowOffset: 0,
      rowCount: offset,
      bounds: table.bounds,
    },
  ];
  table.sources.push({
    pageNumber: pageNumber,
    rowOffset: offset,
    rowCount: count,
    bounds: fragment.bounds,
  });

  if (!table.headerRows && fragment.headerRows) {
    table.columns = fragment.columns;
    table.missingColumns = fragment.missingColumns;
  }

  for (const merge of fragment.merges) {
    const dataRow = merge.row - fragment.headerRows - skip;

    if (dataRow >= 0) {
      table.merges.push({
        ...merge,
        row: table.headerRows + offset + dataRow,
      });
    }
  }

  for (let i = skip; i < fragment.rows.length; i++) {
    table.rows.push(fragment.rows[i]);
  }
}
