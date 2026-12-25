import type { ExtractedTable } from '../../extraction/extraction.types.js';

const MAX_ROWS = 30;
const MAX_CHARACTERS = 12_000;
const MAX_EXCERPTS = 64;
const MAX_EXCERPT_LENGTH = 4000;

export interface SummarySource {
  metadata: { pageNumber?: number; sheetName?: string };
  chunks: { text: string }[];
  tables: { summary: string | null }[];
  images: { description: string | null }[];
}

/**
 * Samples evenly across the document so the final sections have the same
 * chance of inclusion as the opening ones. No S3 keys or binary data leave here.
 * @param records Enriched pages or worksheets in document order.
 * @returns Bounded JSON, or null when no usable evidence was extracted.
 */
export function documentSample(records: SummarySource[]): string | null {
  const parts = [];

  for (const { metadata, chunks, tables, images } of records) {
    const source = { page: metadata.pageNumber, sheet: metadata.sheetName };

    for (const { text } of chunks) {
      if (text.trim()) {
        parts.push({ ...source, kind: 'text', text });
      }
    }

    for (const { summary } of tables) {
      if (summary?.trim()) {
        parts.push({ ...source, kind: 'table', text: summary });
      }
    }

    for (const { description } of images) {
      if (description?.trim()) {
        parts.push({ ...source, kind: 'image', text: description });
      }
    }
  }

  if (!parts.length) {
    return null;
  }

  const count = Math.min(parts.length, MAX_EXCERPTS);
  const excerpts = [];

  for (let i = 0; i < count; i++) {
    // Include both endpoints, even when the last page contains only a conclusion.
    const index =
      count === 1 ? 0 : Math.round((i * (parts.length - 1)) / (count - 1));
    const part = parts[index];

    excerpts.push({ ...part, text: part.text.slice(0, MAX_EXCERPT_LENGTH) });
  }

  return JSON.stringify({ totalParts: parts.length, excerpts });
}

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
