import type { ExtractedTable, Rect } from './extraction.types.js';

export interface PdfCell {
  x: number;
  right: number;
  text: string;
}

export type PdfRow = PdfCell[];

/** Only the final table can continue onto the next physical page. */
export interface OpenTable {
  table: ExtractedTable;
  pageNumber: number;
  tableIndex: number;
  first: PdfRow;
  last: PdfRow;
}

export interface Drawing extends Rect {
  indices: number[];
}
