import type { ExtractedTable } from '../../extraction/extraction.types.js';
import type { DocumentPart, EnrichedContent } from '../rag.types.js';

const MAX_ROWS = 30;
const MAX_CHARACTERS = 12_000;
const MAX_EXCERPTS = 64;
const MAX_EXCERPT_LENGTH = 4000;

/**
 * Keeps each searchable text paired with its source. The model gets only the
 * content, while the database keeps page references, table labels and image keys.
 * @param records Enriched pages or worksheets in document order.
 * @returns Text chunks, logical tables with their original rows, and image descriptions.
 */
export function documentParts(records: EnrichedContent[]): DocumentPart[] {
  const parts: DocumentPart[] = [];

  for (const { metadata, chunks, tables, images } of records) {
    for (const { text, blockIndex, headingPath } of chunks) {
      if (text.trim()) {
        parts.push({
          chunkType: 'TEXT',
          content: text,
          metadata: { ...metadata, blockIndex, headingPath },
        });
      }
    }

    for (const [tableIndex, table] of tables.entries()) {
      const { summary, columns, rows, sources } = table;

      if (!columns.length) {
        continue;
      }

      // Every table needs a parent embedding, even when Gemini could not summarize it.
      const content =
        summary?.trim() ||
        `Table with ${rows.length} rows. Columns: ${columns.join(', ').slice(0, 3000)}`;

      parts.push({
        chunkType: 'TABLE',
        content,
        table: { columns, rows },
        metadata: {
          ...metadata,
          tableIndex,
          columns,
          rowCount: rows.length,
          sources,
        },
      });
    }

    for (const { description, s3Key, mimeType, source, bounds } of images) {
      if (description?.trim()) {
        parts.push({
          chunkType: 'IMAGE',
          content: description,
          metadata: { ...metadata, imageKey: s3Key, mimeType, source, bounds },
        });
      }
    }
  }

  return parts;
}

/**
 * Samples only the overview input. Embeddings always use every available part.
 * @param parts Searchable content in document order.
 * @returns Bounded JSON without storage keys, or null for an empty document.
 */
export function documentSample(parts: DocumentPart[]): string | null {
  if (!parts.length) {
    return null;
  }

  const count = Math.min(parts.length, MAX_EXCERPTS);
  const excerpts = [];

  for (let i = 0; i < count; i++) {
    // Include both endpoints, even when the last page contains only a conclusion.
    const index =
      count === 1 ? 0 : Math.round((i * (parts.length - 1)) / (count - 1));
    const { metadata, chunkType, content } = parts[index];

    excerpts.push({
      page: metadata.pageNumber,
      sheet: metadata.sheetName,
      kind: chunkType.toLowerCase(),
      text: content.slice(0, MAX_EXCERPT_LENGTH),
    });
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
