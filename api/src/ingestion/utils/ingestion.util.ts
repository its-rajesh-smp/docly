import type { Page } from 'mupdf';
import type { ExtractedPage } from '../ingestion.types.js';

interface Block {
  std?: string;
  contents?: Block[];
  lines?: { text: string }[];
}

/**
 * Locate tables in a separate pass so segmentation preserves the original page output.
 * @param page Open MuPDF page.
 * @returns Page-local tables with the first row preserved, even without a header.
 */
export function extractTables(page: Page): ExtractedPage['tables'] {
  const content = page.toStructuredText('segment,table-hunt,vectors');

  try {
    const data = JSON.parse(content.asJSON()) as { blocks: Block[] };
    const tables: ExtractedPage['tables'] = [];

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
      const rows = readRows(table); // Converts cells into arrays and removes empty rows and columns

      // A paragraph above a two-part footer can look like a table to MuPDF.
      const populated = rows.filter((row) => row.filter(Boolean).length >= 2);

      if (populated.length >= 2) {
        tables.push({ rows });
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
 * Remove completely empty grid tracks while keeping individual blank cells aligned.
 * @param table MuPDF table structure.
 */
function readRows(table: Block): string[][] {
  const rows: string[][] = [];
  const columns = new Set<number>();

  for (const row of descendants(table.contents ?? [], 'TR')) {
    const cells = (row.contents ?? []).filter(
      (block) => block.std === 'TD' || block.std === 'TH',
    );

    // Extracts plain text from each cell
    const values = cells.map(cellText);

    if (!values.some(Boolean)) continue;

    rows.push(values);

    values.forEach((value, index) => {
      if (value) columns.add(index);
    });
  }

  const indices = [...columns].sort((a, b) => a - b);

  return rows.map((row) => indices.map((index) => row[index] ?? ''));
}
