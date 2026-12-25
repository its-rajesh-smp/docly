import { inferHeaderRows } from './infer-header-rows.js';
import type {
  ExtractedTable,
  TableCell,
  TableRow,
} from '../extraction.types.js';
import { columnNames } from './column-names.js';

/**
 * Aligns merged and uneven rows while keeping source values as strings.
 * @param source Cells in reading order, with optional merge dimensions.
 * @param options Header count, table bounds and whether covered cells are omitted.
 * @returns Unique columns, rectangular data rows and source merge positions.
 */
export function normalizeTable(
  source: (string | TableCell)[][],
  options: {
    headerRows?: number;
    bounds?: ExtractedTable['bounds'];
    compact?: boolean;
  } = {},
): ExtractedTable {
  const merges: ExtractedTable['merges'] = [];
  const occupiedUntil: number[] = [];
  const grid: TableRow[] = [];
  let width = 0;

  for (const [rowIndex, cells] of source.entries()) {
    const row: TableRow = [];
    let column = 0;

    for (const cell of cells) {
      // Compact grids omit covered cells. Regular PDF tables include placeholders.
      if (options.compact) {
        while (occupiedUntil[column] > rowIndex) {
          column++;
        }
      }

      const value = typeof cell === 'string' ? { text: cell } : cell;
      const rowspan = Math.max(1, value.rowspan || 1);
      const colspan = Math.max(1, value.colspan || 1);

      row[column] = value.text.trim() ? value.text : null;

      if (rowspan > 1 || colspan > 1) {
        merges.push({ row: rowIndex, column, rowspan, colspan });

        for (let i = column; i < column + colspan; i++) {
          occupiedUntil[i] = rowIndex + rowspan;
        }
      }

      width = Math.max(width, column + colspan);
      column += options.compact ? colspan : 1;
    }

    grid.push(row);
  }

  const headerRows = options.headerRows
    ? Math.min(options.headerRows, grid.length)
    : inferHeaderRows(grid);

  // Expand parent headings only. Repeating a merged amount would inflate totals.
  for (const { row, column, colspan } of merges) {
    if (row < headerRows) {
      const label = grid[row][column];

      for (let i = column + 1; i < column + colspan; i++) {
        grid[row][i] = label;
      }
    }
  }

  const headers = grid.slice(0, headerRows);
  const columns = columnNames(headers, width);
  // A literal header such as "Column 1" must survive context recovery.
  const missingColumns = columns.flatMap((_, i) =>
    headers.some((row) => row[i]?.trim()) ? [] : [i],
  );
  const rows = grid.slice(headerRows);

  for (const row of rows) {
    for (let i = 0; i < width; i++) {
      row[i] ??= null;
    }
  }

  return {
    columns,
    rows,
    headerRows,
    missingColumns,
    merges,
    bounds: options.bounds,
  };
}
