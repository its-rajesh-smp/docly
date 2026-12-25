import type { ExtractedTable } from '../extraction.types.js';
import { columnNames } from './column-names.js';

/**
 * Uses the first row as labels for Word, Excel and CSV. PDF tables can
 * explicitly keep that row as data when the layout has no heading.
 * @param source Rows in source order, with original strings intact.
 * @param headerRows Number of leading rows that supply column names.
 * @returns Rectangular data with unique labels and explicit missing positions.
 */
export function normalizeTable(
  source: string[][],
  headerRows = 1,
): ExtractedTable {
  const width = source.reduce((max, row) => Math.max(max, row.length), 0);
  const count = Math.min(headerRows, source.length);
  const headers = source.slice(0, count);
  const columns = columnNames(headers, width);

  // A literal "Column 1" is a real label. Only fill positions that were blank.
  const missingColumns = columns.flatMap((_, i) =>
    headers.some((row) => row[i]?.trim()) ? [] : [i],
  );
  const rows = source
    .slice(count)
    .map((row) => columns.map((_, i) => row[i] ?? null));

  return { columns, rows, headerRows: count, missingColumns };
}
