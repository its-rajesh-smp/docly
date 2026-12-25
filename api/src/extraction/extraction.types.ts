import type { Rect, VectorGraphics } from '@llamaindex/liteparse';

export interface TableCell {
  text: string;
  rowspan?: number;
  colspan?: number;
}

export type TableRow = (string | null)[];

export interface ExtractedTable {
  headingPath?: string[];
  context?: string[];
  columns: string[];
  /** Data only. Missing cells and positions covered by a merge are null. */
  rows: TableRow[];
  /** Number of source rows used to build the column names. */
  headerRows: number;
  /** Positions still using generated names rather than document labels. */
  missingColumns: number[];
  /** Zero-based positions in the source grid, including its headers. */
  merges: { row: number; column: number; rowspan: number; colspan: number }[];
  /** Data row ranges in a multi-page table, excluding repeated headers. */
  sources?: {
    pageNumber: number;
    rowOffset: number;
    rowCount: number;
    bounds?: Rect;
  }[];
  /** Zero-based indices of labels supplied by surrounding text. */
  recoveredColumns?: number[];
  bounds?: Rect;
}

export interface ExtractedImage {
  source?: 'embedded' | 'vector';
  bytes: Buffer;
  mimeType: string;
  bounds?: Rect;
}

/** Table and image indices are local to the containing page, sheet or document. */
export type ExtractedBlock = { bounds?: Rect; headingPath?: string[] } & (
  | { type: 'heading'; text: string; level?: number }
  | { type: 'paragraph'; text: string }
  | { type: 'list_item'; text: string; level?: number; marker?: string }
  | { type: 'code' | 'grid_fallback'; text: string }
  | { type: 'table'; tableIndex: number }
  | { type: 'table_continuation'; sourcePage: number; sourceTableIndex: number }
  | { type: 'image'; imageIndex: number }
  | { type: 'rule' }
);

export interface ParsedContent {
  metadata: {
    pageNumber?: number;
    sheetName?: string;
    /** Media segment start in seconds. */
    startTime?: number;
    /** Media segment end in seconds. */
    endTime?: number;
  };
  blocks: ExtractedBlock[];
  tables: ExtractedTable[];
  images: ExtractedImage[];
  vectorGraphics?: VectorGraphics;
}

export interface TextChunk {
  text: string;
  headingPath: string[];
  blockIndex: number;
  chunkIndex: number;
}

export interface ExtractedContent extends ParsedContent {
  chunks: TextChunk[];
}
