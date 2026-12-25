export interface ExtractedTable {
  columns: string[];
  rows: (string | null)[][];
  sourcePages: number[];
}

export interface ExtractedImage {
  mimeType: string;
  bytes: Buffer;
}

export type ExtractedBlock =
  | { type: 'markdown'; text: string; headingPath: string }
  | { type: 'table'; tableIndex: number }
  | { type: 'image'; imageIndex: number };

export interface ExtractedContent {
  metadata: { pageNumber?: number; sheetName?: string };
  blocks: ExtractedBlock[];
  tables: ExtractedTable[];
  images: ExtractedImage[];
}
