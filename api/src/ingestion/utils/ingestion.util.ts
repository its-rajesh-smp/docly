import type { Page, Rect } from 'mupdf';
import type { ExtractedTable } from '../ingestion.types.js';

interface Block {
  bbox?: { x: number; y: number; w: number; h: number };
  type?: string;
  xpos?: number[];
  ypos?: number[];
  std?: string;
  contents?: Block[];
  lines?: { text: string }[];
}

/**
 * Find tables on one PDF page.
 *
 * First, read the tags that tell us which text belongs to each row and cell.
 * If this fails or gives us no usable tables, ask MuPDF to work out the
 * rows and columns from the positions of text and lines on the page.
 *
 * @param page The PDF page to search.
 * @returns Tables found on this page, or an empty array if none were found.
 * Each table includes its first row, whether it contains headings or data.
 */
export function extractTables(page: Page): ExtractedTable[] {
  try {
    const tagged = detectTables(page, 'structured');

    if (tagged.length) return tagged;
  } catch {
    // Even if the PDF tags are broken, we can still try the visible layout.
  }

  return detectTables(page, 'geometric');
}

/**
 * Try one way of finding tables and filter out likely false matches.
 * For example, MuPDF can mistake a paragraph and a footer for two table rows.
 *
 * @param page The PDF page to search.
 * @param method 'structured' reads the PDF's tags. 'geometric' uses the page layout.
 */
function detectTables(page: Page, method: ExtractedTable['extractionMethod']) {
  const options =
    method === 'structured' ? 'structured' : 'segment,table-hunt,vectors';
  const content = page.toStructuredText(options);

  try {
    const data = JSON.parse(content.asJSON()) as { blocks: Block[] };
    const tables: ExtractedTable[] = [];

    /*
    MuPDF groups the text inside cells, rows and tables. A simple table looks like this.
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

    for (const table of descendants(data.blocks, 'Table')) {
      const extracted =
        method === 'structured' ? readTaggedTable(table) : readTable(table);

      // Normally we need at least two rows with two or more filled cells each.
      const populated = extracted.rows.filter(
        (row) => row.filter(Boolean).length >= 2,
      );

      // Also accept a single heading above two or more cells in a tagged table.
      const hasSpanningHeading =
        method === 'structured' &&
        extracted.rows.length === 2 &&
        extracted.rows[0].filter(Boolean).length === 1 &&
        extracted.rows[1].filter(Boolean).length >= 2;

      if (populated.length >= 2 || hasSpanningHeading) {
        tables.push(extracted);
      }
    }

    return tables;
  } finally {
    content.destroy();
  }
}

/**
 * Search inside nested sections for tables, rows or text.
 * Stop at each table so its rows stay separate from the surrounding table.
 *
 * @param blocks The parts of the page to search.
 * @param tag What to look for, such as 'Table', 'TR' for a row, or 'text'.
 */
function descendants(blocks: Block[], tag: string): Block[] {
  const matches: Block[] = [];

  for (const block of blocks) {
    if (block.std === tag || block.type === tag) {
      matches.push(block);
    } else if (block.contents && block.std !== 'Table') {
      matches.push(...descendants(block.contents, tag));
    }
  }

  return matches;
}

/**
 * Join all the lines in a cell so a sentence that wraps stays in one value.
 * @param block The cell or a part of the cell that contains text.
 */
function cellText(block: Block): string {
  const lines = block.lines?.map((line) => line.text) ?? [];
  const children = block.contents?.map(cellText) ?? [];

  return [...lines, ...children].join(' ').trim();
}

interface TaggedCell {
  value: string;
  bounds: Rect | null;
}

/**
 * Find the smallest box that covers all the supplied boxes.
 * @param rectangles Boxes around pieces of text or entire cells on the page.
 * @returns The combined box, or null if no positions are available.
 */
function enclosingBounds(rectangles: (Rect | null)[]): Rect | null {
  let result: Rect | null = null;

  for (const rect of rectangles) {
    if (!rect) continue;

    if (!result) {
      result = [...rect];
      continue;
    }

    result[0] = Math.min(result[0], rect[0]);
    result[1] = Math.min(result[1], rect[1]);
    result[2] = Math.max(result[2], rect[2]);
    result[3] = Math.max(result[3], rect[3]);
  }

  return result;
}

/**
 * Read the rows marked in the PDF. Sometimes the PDF groups several rows
 * under one row tag. Use the cell positions to split them back into rows.
 *
 * @param table A table the PDF identifies with a Table tag.
 */
function taggedRows(table: Block): TaggedCell[][] {
  const rows: TaggedCell[][] = [];
  let repaired = false;

  for (const row of descendants(table.contents ?? [], 'TR')) {
    let cells: TaggedCell[] = [];

    for (const cell of row.contents ?? []) {
      if (cell.std !== 'TD' && cell.std !== 'TH') continue;

      const rectangles = descendants(cell.contents ?? [], 'text').map(
        ({ bbox }): Rect | null =>
          bbox ? [bbox.x, bbox.y, bbox.x + bbox.w, bbox.y + bbox.h] : null,
      );
      const bounds = enclosingBounds(rectangles);
      const previous = cells.at(-1)?.bounds;

      // A new visual row starts below the previous cell and back to its left.
      if (
        bounds &&
        previous &&
        bounds[0] < previous[0] &&
        bounds[1] >= previous[3]
      ) {
        rows.push(cells);
        cells = [];
        repaired = true;
      }

      cells.push({ value: cellText(cell).replace(/\s+/g, ' '), bounds });
    }

    if (cells.length) rows.push(cells);
  }

  if (repaired) {
    const positions = rows.map((cells) => ({
      cells,
      top: enclosingBounds(cells.map((cell) => cell.bounds))?.[1] ?? Infinity,
    }));

    return positions.sort((a, b) => a.top - b.top).map(({ cells }) => cells);
  }

  return rows;
}

/**
 * Use cell positions to work out where to leave blanks in a short row.
 * For example, if a label covers two rows, leave its column blank in the
 * second row so the next value stays under the right heading.
 *
 * @param row The row to align.
 * @param reference The row with the most cells. Its cells show where columns start.
 */
function alignCells(row: TaggedCell[], reference: TaggedCell[]): TaggedCell[] {
  if (row.length === reference.length) return row;

  const aligned = reference.map((): TaggedCell => ({
    value: '',
    bounds: null,
  }));
  let next = 0;

  for (const [index, cell] of row.entries()) {
    const last = reference.length - (row.length - index);
    let target = next;
    let distance = Infinity;

    for (let column = next; column <= last; column++) {
      const anchor = reference[column].bounds;
      if (!anchor || !cell.bounds) continue;

      const gap = Math.abs(anchor[0] - cell.bounds[0]);

      if (gap < distance) {
        distance = gap;
        target = column;
      }
    }

    aligned[target] = cell;
    next = target + 1;
  }

  return aligned;
}

/**
 * Build a table from the rows and cells marked in the PDF.
 * MuPDF gives us the position of the text inside each cell, so the boxes
 * we save cover the text and may be smaller than the visible cells.
 *
 * @param table A table the PDF identifies with a Table tag.
 */
function readTaggedTable(table: Block): ExtractedTable {
  const rows = taggedRows(table).filter((row) =>
    row.some((cell) => cell.value),
  );
  const reference = rows.reduce<TaggedCell[]>(
    (widest, row) => (row.length > widest.length ? row : widest),
    [],
  );
  const aligned = rows.map((row) => alignCells(row, reference));
  const cellBounds = aligned.map((row) => row.map((cell) => cell.bounds));

  return {
    extractionMethod: 'structured',
    rows: aligned.map((row) => row.map((cell) => cell.value)),
    bounds: enclosingBounds(cellBounds.flat()),
    columnBoundaries: [],
    rowBoundaries: [],
    cellBounds,
  };
}

/**
 * Build a table from the grid MuPDF found on the page.
 * Remove empty rows and columns, but keep their original positions when
 * calculating where the remaining cells appear on the page.
 *
 * @param table A table MuPDF detected from the positions of text and lines.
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

  return {
    extractionMethod: 'geometric',
    rows,
    bounds,
    columnBoundaries: x,
    rowBoundaries: y,
    cellBounds,
  };
}
