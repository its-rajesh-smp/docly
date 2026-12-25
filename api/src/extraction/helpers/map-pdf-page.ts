import type { ParsedContent } from '../extraction.types.js';
import type { OpenTable, PdfRow } from '../pdf.types.js';
import { alignedColumns } from '../utils/aligned-columns.js';
import { normalizeTable } from '../utils/normalize-table.js';
import { pdfHeader } from '../utils/pdf-header.js';
import { mergePdfTables } from './merge-pdf-tables.js';

/**
 * Groups aligned rows into tables. Consecutive prose stays together so a
 * printed line break does not create a separate search chunk.
 * @param rows Positioned text from one page, ordered top to bottom.
 * @param pageNumber One-based page number for table source references.
 * @param previous Last open table, if the preceding page ended with one.
 * @returns The page and any table that might continue on the next page.
 */
export function mapPdfPage(
  rows: PdfRow[],
  pageNumber: number,
  previous?: OpenTable,
) {
  const page: ParsedContent = {
    metadata: { pageNumber },
    blocks: [],
    tables: [],
    images: [],
  };
  let open: OpenTable | undefined;

  for (let start = 0; start < rows.length;) {
    const first = rows[start];
    let end = start + 1;

    while (
      first.length > 1 &&
      end < rows.length &&
      alignedColumns(first, rows[end])
    ) {
      end++;
    }

    const group = rows.slice(start, end);
    const prior = page.blocks.at(-1);
    const caption =
      start === 1 &&
      prior?.type === 'paragraph' &&
      /^table\b.*continued/i.test(prior.text);
    const atBoundary = start === 0 || caption;
    start = end;

    // Only a continuation caption may come between two fragments.
    if (
      previous &&
      atBoundary &&
      mergePdfTables(previous, group, page, pageNumber)
    ) {
      open = previous;
      continue;
    }

    if (group.length > 1) {
      const cells = group.map((row) => row.map((cell) => cell.text));
      const table = normalizeTable(cells, pdfHeader(group) ? 1 : 0);
      const tableIndex = page.tables.length;

      page.tables.push(table);
      page.blocks.push({ type: 'table', tableIndex });
      open = {
        table,
        pageNumber,
        tableIndex,
        first,
        last: group[group.length - 1],
      };
      continue;
    }

    open = undefined;
    const line = first.map((cell) => cell.text).join(' ');

    if (prior?.type === 'paragraph') {
      prior.text += '\n' + line;
    } else {
      page.blocks.push({ type: 'paragraph', text: line });
    }
  }

  return { page, open };
}
