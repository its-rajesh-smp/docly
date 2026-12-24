export type Source = {
  pageNumber?: number;
  sheet?: string;
  table?: number;
  image?: number;
};

export type TableRow = {
  rowNumber: number;
  data: Record<string, string | null>;
};

export type Chunk = {
  kind: 'TEXT' | 'TABLE' | 'IMAGE';
  content: string;
  metadata: Source & {
    columns?: string[];
    firstRow?: number;
    lastRow?: number;
    model?: string;
  };
  rows?: TableRow[];
  image?: { mimeType: string; data: string };
};

export type IndexedChunk = Omit<Chunk, 'image'> & { embedding: number[] };

export type ChunkBatch = {
  embeddings: (Omit<IndexedChunk, 'rows'> & {
    id: string;
    chunkIndex: number;
  })[];
  rows: (TableRow & { embeddingId: string })[];
};

export type FolderScope = {
  userId: string;
  folderId: string;
};

export type VersionScope = FolderScope & {
  versionId: string;
};

export type SearchResult = {
  fileId: string;
  name: string;
  chunkIndex: number;
  content: string;
  metadata: Chunk['metadata'];
};
