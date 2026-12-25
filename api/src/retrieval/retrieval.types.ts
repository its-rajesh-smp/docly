import type { ChunkType } from '../generated/prisma/enums.js';
import type { ExtractedTable } from '../extraction/extraction.types.js';

export type FolderScope = {
  userId: string;
  folderId: string;
};

export type SearchInput = {
  query: string;
  fileId?: string;
  kind?: ChunkType;
};

export type PageInput = {
  fileId: string;
  pageNumber: number;
  offset?: number;
};

export type TableInput = {
  fileId: string;
  chunkIndex: number;
  startRow?: number;
};

export interface RetrievalHit {
  fileId: string;
  fileName: string;
  chunkIndex: number;
  kind: ChunkType;
  content: string;
  metadata: {
    pageNumber?: number;
    sheetName?: string;
    headingPath?: string[];
    columns?: string[];
    rowCount?: number;
    sources?: ExtractedTable['sources'];
  };
  rows: { rowNumber: number; data: Record<string, string | null> }[];
}

export interface CatalogTable {
  id: string;
  fileId: string;
  fileName: string;
  tableNumber: number;
  chunkIndex: number;
  metadata: RetrievalHit['metadata'];
}

export type QueryRow =
  | RetrievalHit['rows'][number]
  | {
      label: string | null;
      result: string | null;
      matched: number;
      used: number;
    };

export interface TableSelection {
  fileId: string;
  tableNumber?: number;
  pageNumber?: number;
  offset?: number;
  startRow?: number;
}
