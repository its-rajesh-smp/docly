import { parse } from 'csv-parse/sync';
import type { ParsedContent } from '../extraction.types.js';
import { normalizeTable } from '../utils/normalize-table.js';

/**
 * Reads CSV cells as strings to preserve identifiers and leading zeros.
 * @param bytes Original CSV bytes.
 */
export function parseCsv(bytes: Buffer): ParsedContent[] {
  const rows = parse(bytes, {
    bom: true,
    skip_empty_lines: true,
    relax_column_count: true,
  }) as string[][];

  return [
    {
      metadata: { pageNumber: 1 },
      blocks: [{ type: 'table', tableIndex: 0 }],
      tables: [normalizeTable(rows)],
      images: [],
    },
  ];
}
