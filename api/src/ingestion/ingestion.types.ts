import type { Color, Rect } from 'mupdf';

export interface ExtractionOptions {
  includeImageData?: boolean;
  renderPages?: boolean;
}

export interface TextLine {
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
  tables: { rows: string[][] }[];
  images: {
    bounds: Rect;
    width: number;
    height: number;
    pngBase64?: string;
  }[];
  vectors: {
    bounds: Rect;
    color: Color;
    isStroked: boolean;
    isRectangle: boolean;
  }[];
  needsOcr: boolean;
  pngBase64?: string;
}
