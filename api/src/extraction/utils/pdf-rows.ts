import type { StructuredTextItem } from 'unpdf';
import type { PdfRow } from '../pdf.types.js';

/**
 * Rebuilds lines from positioned glyphs. PDF coordinates start at the bottom,
 * so higher baselines come first and small vertical differences are rounding.
 * @param items Text runs from one PDF page.
 * @returns Cells in reading order, excluding standalone page footers.
 */
export function pdfRows(items: StructuredTextItem[]) {
  const lines: StructuredTextItem[][] = [];
  const visible = items.filter((item) => item.str.trim());

  for (const item of visible.sort((a, b) => b.y - a.y)) {
    const line = lines.at(-1);

    if (line && Math.abs(line[0].y - item.y) < 2) {
      line.push(item);
    } else {
      lines.push([item]);
    }
  }

  const rows: PdfRow[] = [];

  for (const line of lines) {
    const cells: PdfRow = [];

    for (const item of line.sort((a, b) => a.x - b.x)) {
      const previous = cells.at(-1);
      const right = item.x + item.width;
      const text = item.str.trim();

      // A gap wider than a character usually separates columns, not words.
      if (!previous || item.x - previous.right > Math.max(8, item.fontSize)) {
        cells.push({ x: item.x, right, text });
      } else {
        previous.text += (item.x > previous.right ? ' ' : '') + text;
        previous.right = right;
      }
    }

    const last = cells.at(-1);

    if (last && !/^page\s+\d+(?:\s+of\s+\d+)?$/i.test(last.text)) {
      rows.push(cells);
    }
  }

  return rows;
}
