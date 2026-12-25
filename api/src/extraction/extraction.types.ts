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

export interface ExtractedContent {
  metadata: {
    pageNumber?: number;
    sheetName?: string;
    /** Media segment start in seconds. Required for audio, video */
    startTime?: number;
    /** Media segment end in seconds. Required for audio, video*/
    endTime?: number;
  };
  text: string;
  tables: ExtractedTable[];
  images: ExtractedImage[];
  vectorGraphics?: VectorGraphics;
}
