import type {
  ExtractedContent,
  ExtractedImage,
  ExtractedTable,
} from '../extraction/extraction.types.js';
import type { ChunkType } from '../generated/prisma/enums.js';

export type EnrichedContent = Omit<ExtractedContent, 'tables' | 'images'> & {
  tables: (ExtractedTable & { summary: string | null })[];
  images: (Omit<ExtractedImage, 'bytes'> & {
    s3Key: string;
    description: string | null;
  })[];
};

export interface DocumentPart {
  chunkType: ChunkType;
  content: string;
  metadata: Record<string, unknown>;
}

export interface EmbeddedPart extends DocumentPart {
  chunkIndex: number;
  embedding: number[];
}
