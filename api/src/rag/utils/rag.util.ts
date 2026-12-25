import type { ExtractedTable } from '../../extraction/extraction.types.js';

const MAX_ROWS = 30;
const MAX_CHARACTERS = 12_000;

/**
 * Bounds Gemini input without cutting JSON or splitting a number mid-cell.
 * Very wide tables use the same leading columns for both headings and values.
 * @param table Normalized table with all source rows intact.
 * @returns A JSON sample with the original dimensions even when data is omitted.
 */
export function tableSample(table: ExtractedTable): string {
  const { columns, rows, context, headingPath } = table;
  const sample: (string | null)[][] = [];
  const input = {
    context: [...(headingPath ?? []), ...(context ?? [])]
      .join('\n')
      .slice(-1500),
    rowCount: rows.length,
    columnCount: columns.length,
    columns: columns.slice(0, 500).map((label) => label.slice(0, 150)),
    sample,
  };

  // Leave space for values when a worksheet has thousands of columns.
  while (JSON.stringify(input.columns).length > 3000) {
    input.columns.length = Math.floor(input.columns.length / 2);
  }

  // Control characters can expand when escaped as JSON.
  if (JSON.stringify(input).length > MAX_CHARACTERS) {
    input.context = '';
  }

  let remaining = MAX_CHARACTERS - JSON.stringify(input).length;

  for (const row of rows.slice(0, MAX_ROWS)) {
    const values = row.slice(0, input.columns.length);
    const cost = JSON.stringify(values).length + 1;

    if (cost > remaining) {
      continue;
    }

    sample.push(values);
    remaining -= cost;
  }

  return JSON.stringify(input);
}
