import type { Page, Rect } from 'mupdf';
import type { ExtractedTable } from '../ingestion.types.js';

interface Block {
  type?: string;
  xpos?: number[];
  ypos?: number[];
  std?: string;
  contents?: Block[];
  lines?: { text: string }[];
}

/**
 * Locate tables in a separate pass so segmentation preserves the original page output.
 * @param page Open MuPDF page.
 * @returns Page-local tables with the first row preserved, even without a header.
 */
export function extractTables(page: Page): ExtractedTable[] {
  const content = page.toStructuredText('segment,table-hunt,vectors');

  try {
    const data = JSON.parse(content.asJSON()) as { blocks: Block[] };
    const tables: ExtractedTable[] = [];

    /*
    `mupdf` have a way to extract PDFs but it won't return PDFs as is it returns this following struture.
    Table
      ├── TR (Table Row)
      │    ├── TH (Header Cell)
      │    │    └── Text → Region
      │    └── TH
      │         └── Text → Revenue
      └── TR
            ├── TD (Data Cell)
            │    └── Text → Europe
            └── TD
                └── Text → 4.5
    */

    // 	Finds tables and rows inside nested JSON
    for (const table of descendants(data.blocks, 'Table')) {
      const extracted = readTable(table);

      // A paragraph above a two-part footer can look like a table to MuPDF.
      const populated = extracted.rows.filter(
        (row) => row.filter(Boolean).length >= 2,
      );

      if (populated.length >= 2) {
        tables.push(extracted);
      }
    }

    return tables;
  } finally {
    content.destroy();
  }
}

/**
 * Find matching structure tags through nested sections and row groups.
 * @param blocks Current level of the MuPDF structure tree.
 * @param tag Standard PDF structure tag to collect. The tag tells the function which elements to collect.
 */
function descendants(blocks: Block[], tag: string): Block[] {
  const matches: Block[] = [];

  for (const block of blocks) {
    if (block.std === tag) {
      matches.push(block);
    } else if (block.contents && block.std !== 'Table') {
      matches.push(...descendants(block.contents, tag));
    }
  }

  return matches;
}

/**
 * Collect text from all lines and nested blocks of a cell.
 * @param block Cell or one of its descendants.
 */
function cellText(block: Block): string {
  const lines = block.lines?.map((line) => line.text) ?? [];
  const children = block.contents?.map(cellText) ?? [];

  return [...lines, ...children].join(' ').trim();
}

/**
 * Preserve the original grid indices before dropping empty rows and columns.
 * @param table MuPDF table structure.
 */
function readTable(table: Block): ExtractedTable {
  const blocks = table.contents ?? [];
  const grid = blocks.find((block) => block.type === 'grid');
  const x = grid?.xpos ?? [];
  const y = grid?.ypos ?? [];

  const bounds: Rect | null =
    x.length >= 2 && y.length >= 2
      ? [x[0], y[0], x[x.length - 1], y[y.length - 1]]
      : null;

  const sourceRows = descendants(blocks, 'TR');
  const retained: { index: number; values: string[] }[] = [];
  const columns = new Set<number>();

  for (const [index, row] of sourceRows.entries()) {
    const cells = (row.contents ?? []).filter(
      (block) => block.std === 'TD' || block.std === 'TH',
    );

    // Extracts plain text from each cell
    const values = cells.map(cellText);

    if (!values.some(Boolean)) continue;

    retained.push({ index, values });

    values.forEach((value, index) => {
      if (value) columns.add(index);
    });
  }

  const indices = [...columns].sort((a, b) => a - b);

  const rows = retained.map(({ values }) =>
    indices.map((column) => values[column] ?? ''),
  );

  const cellBounds = retained.map(({ index, values }) => {
    // Merged cells can leave fewer TD elements than grid columns.
    const aligned =
      y.length === sourceRows.length + 1 && x.length === values.length + 1;

    return indices.map((column): Rect | null => {
      if (!aligned || column >= values.length) return null;

      return [x[column], y[index], x[column + 1], y[index + 1]];
    });
  });

  return { rows, bounds, columnBoundaries: x, rowBoundaries: y, cellBounds };
}
