import type { Color, Rect } from 'mupdf';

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
    bounds: Rect;
    width: number;
    height: number;
    pngBase64: string;
    hash?: string;
    status?: 'candidate' | 'duplicate' | 'filtered';
  }[];
  vectors: {
    bounds: Rect;
    color: Color;
    isStroked: boolean;
    isRectangle: boolean;
  }[];
  pngBase64?: string;
}
