import type { Rect, VectorGraphics } from '@llamaindex/liteparse';

export interface ExtractedTable {
  rows: string[][];
  headerRows?: number;
  bounds?: Rect;
}

export interface ExtractedImage {
  bytes: Buffer;
  mimeType: string;
  bounds?: Rect;
}

/** Table and image indices are local to the containing page, sheet or document. */
export type ExtractedBlock = { bounds?: Rect } & (
  | { type: 'heading'; text: string; level?: number }
  | { type: 'paragraph'; text: string }
  | { type: 'list_item'; text: string; level?: number; marker?: string }
  | { type: 'code' | 'grid_fallback'; text: string }
  | { type: 'table'; tableIndex: number }
  | { type: 'image'; imageIndex: number }
  | { type: 'rule' }
);

export interface ExtractedContent {
  metadata: {
    pageNumber?: number;
    sheetName?: string;
    /** Media segment start in seconds. Required for audio, video */
    startTime?: number;
    /** Media segment end in seconds. Required for audio, video*/
    endTime?: number;
  };
  blocks: ExtractedBlock[];
  tables: ExtractedTable[];
  images: ExtractedImage[];
  vectorGraphics?: VectorGraphics;
}
