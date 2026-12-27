import type { Color, Rect } from 'mupdf';
import { z } from 'zod';

export const imageAnalysisSchema = z.object({
  summary: z.string().trim().min(1),
  transcription: z.string(),
});

export type ImageAnalysis = z.infer<typeof imageAnalysisSchema>;

export interface AnalyzedImage {
  imageId: string;
  hash: string;
  analysis: ImageAnalysis;
}

export type TextLine = {
  text: string;
  x: number;
  y: number;
  bbox: { x: number; y: number; w: number; h: number };
  font: {
    name: string;
    size: number;
    weight: string;
    style: string;
    family: string;
  };
};

export interface ExtractedTable {
  summary?: string;
  hasHeader?: boolean;
  // Each suggestion matches a column. Null leaves its original heading alone.
  suggestedHeaders?: (string | null)[];
  extractionMethod: 'structured' | 'geometric';
  rows: string[][];
  bounds: Rect | null;
  // Tagged tables have text bounds but no grid edges.
  columnBoundaries: number[];
  rowBoundaries: number[];
  // Same indices as rows. Null means the cell extent could not be resolved.
  cellBounds: (Rect | null)[][];
}

export interface ExtractedPage {
  pageNumber: number;
  bounds: Rect;
  text: string;
  textBlocks: {
    type: 'text';
    bbox: TextLine['bbox'];
    lines: TextLine[];
  }[];
  tables: ExtractedTable[];
  images: {
    source: 'embedded' | 'vector';
    bounds: Rect;
    width: number;
    height: number;
    pngBase64: string;
    hash?: string;
    status?: 'candidate' | 'duplicate' | 'filtered';
    analysis?: ImageAnalysis;
  }[];
  vectors: {
    bounds: Rect;
    color: Color;
    isStroked: boolean;
    isRectangle: boolean;
  }[];
  pngBase64?: string;
}
