import { Injectable } from '@nestjs/common';
import mupdf, { type Pixmap, type Rect } from 'mupdf';
import type { ExtractedPage } from './ingestion.types.js';

type Vector = ExtractedPage['vectors'][number];
type PageImage = ExtractedPage['images'][number];

interface Region {
  bounds: Rect;
  parts: number;
  paths: number;
  bars: Rect[];
}

const GAP = 5;
const PADDING = 6;

@Injectable()
export class VectorImageService {
  /**
   * Group nearby strokes and copy each drawing from the rendered page.
   * This keeps labels and colors that would be lost by drawing the paths alone.
   *
   * @param page Extracted content before vector images are added.
   * @param bitmap Full page rendered at one pixel per PDF point in RGB.
   * @returns PNGs ready for the same processing as embedded images.
   */
  extract(page: ExtractedPage, bitmap: Pixmap): PageImage[] {
    const regions: Region[] = [];
    const images: PageImage[] = [];
    const excluded = page.images.map((image) => image.bounds);

    page.tables.forEach(({ bounds }) => {
      if (bounds) excluded.push(bounds);
    });

    page.vectors.forEach((vector) => {
      if (this.isCandidate(vector, page.bounds, excluded)) {
        this.group(regions, vector);
      }
    });

    regions.forEach(({ bounds, parts, paths, bars }) => {
      const width = bounds[2] - bounds[0];
      const height = bounds[3] - bounds[1];

      // Forms have many rectangular fields and sometimes a few curved corners.
      // Keep drawings with distinct paths or a group of filled bars.
      const hasDrawing = paths > 0 && parts <= paths * 20;

      if (!hasDrawing && !this.hasBarSeries(bars)) return;

      if (
        width < 12 ||
        height < 12 ||
        width * height > this.area(page.bounds) * 0.95
      ) {
        return;
      }

      const crop = this.includeLabels(bounds, page);
      const image = this.crop(bitmap, crop);

      if (image) images.push(image);
    });

    return images;
  }

  /**
   * Measure the space occupied by a drawing or page.
   * @param bounds Left, top, right and bottom edges in page coordinates.
   */
  private area(bounds: Rect) {
    return (bounds[2] - bounds[0]) * (bounds[3] - bounds[1]);
  }

  /**
   * Look for bars of different lengths that share a baseline and thickness.
   * This avoids mistaking shaded table cells for a bar chart.
   * @param bars Filled rectangles in the same region.
   */
  private hasBarSeries(bars: Rect[]) {
    if (bars.length < 3) return false;

    const series = new Map<string, Set<number>>();

    return bars.some(([x, y, right, bottom]) => {
      const width = Math.round(right - x);
      const height = Math.round(bottom - y);
      const vertical = `vertical-${Math.round(bottom)}-${width}`;
      const horizontal = `horizontal-${Math.round(x)}-${height}`;

      const heights = series.get(vertical) ?? new Set<number>();
      const widths = series.get(horizontal) ?? new Set<number>();

      heights.add(height);
      widths.add(width);
      series.set(vertical, heights);
      series.set(horizontal, widths);

      return heights.size >= 3 || widths.size >= 3;
    });
  }

  /**
   * Skip backgrounds and marks inside tables or existing images before grouping.
   * @param vector A drawing reported by MuPDF.
   * @param page Visible page bounds.
   * @param excluded Areas already handled by table and image extraction.
   */
  private isCandidate(vector: Vector, page: Rect, excluded: Rect[]) {
    const [left, top, right, bottom] = vector.bounds;

    if (!vector.bounds.every(Number.isFinite) || right < left || bottom < top) {
      return false;
    }

    if (
      right <= page[0] ||
      bottom <= page[1] ||
      left >= page[2] ||
      top >= page[3]
    ) {
      return false;
    }

    if (this.area(vector.bounds) > this.area(page) * 0.95) return false;
    if (vector.color.every((channel) => channel >= 0.95)) return false;

    const x = (left + right) / 2;
    const y = (top + bottom) / 2;

    return !excluded.some(
      ([x0, y0, x1, y1]) =>
        x >= x0 - GAP && x <= x1 + GAP && y >= y0 - GAP && y <= y1 + GAP,
    );
  }

  /**
   * Merge touching strokes, including groups connected by a later stroke.
   * @param regions Drawings found so far on this page.
   * @param vector Next stroke or shape to add.
   */
  private group(regions: Region[], vector: Vector) {
    const bounds: Rect = [...vector.bounds];
    const width = bounds[2] - bounds[0];
    const height = bounds[3] - bounds[1];
    const path = !vector.isRectangle && Math.min(width, height) >= 12;
    const bar =
      vector.isRectangle &&
      !vector.isStroked &&
      Math.min(width, height) >= 4 &&
      Math.max(width, height) >= 20;
    const group = {
      bounds,
      parts: 1,
      paths: Number(path),
      bars: bar ? [vector.bounds] : [],
    };

    for (let i = regions.length - 1; i >= 0; i--) {
      const other = regions[i];
      const [left, top, right, bottom] = other.bounds;

      // Bars can share a baseline even when there is space between them.
      const aligned =
        Math.abs(bottom - bounds[3]) <= GAP ||
        Math.abs(left - bounds[0]) <= GAP;
      const gap = group.bars.length && other.bars.length && aligned ? 32 : GAP;

      if (
        left > bounds[2] + gap ||
        right < bounds[0] - gap ||
        top > bounds[3] + gap ||
        bottom < bounds[1] - gap
      ) {
        continue;
      }

      bounds[0] = Math.min(bounds[0], left);
      bounds[1] = Math.min(bounds[1], top);
      bounds[2] = Math.max(bounds[2], right);
      bounds[3] = Math.max(bounds[3], bottom);
      group.parts += other.parts;
      group.paths += other.paths;
      if (other.bars.length > group.bars.length) {
        [group.bars, other.bars] = [other.bars, group.bars];
      }

      other.bars.forEach((rect) => group.bars.push(rect));
      regions.splice(i, 1);

      // The expanded box may now touch a region we checked earlier.
      i = regions.length;
    }

    regions.push(group);
  }

  /**
   * Include short labels near the original drawing without following text into paragraphs.
   * @param bounds Combined box around the drawing.
   * @param page Page containing the surrounding text.
   */
  private includeLabels(bounds: Rect, page: ExtractedPage) {
    const crop: Rect = [...bounds];
    const [left, top, right, bottom] = bounds;

    page.textBlocks.forEach(({ lines }) => {
      lines.forEach(({ bbox: { x, y, w, h } }) => {
        // A rotated axis title can be tall and sit beyond the tick labels.
        const vertical = h > w && w <= 24;
        const sideGap = vertical ? 40 : 12;

        if (
          w > right - left + 40 ||
          h > (vertical ? bottom - top : 36) ||
          x < left - 60 ||
          x + w > right + 60
        ) {
          return;
        }

        if (
          x > right + sideGap ||
          x + w < left - sideGap ||
          y > bottom + 20 ||
          y + h < top - 20
        ) {
          return;
        }

        crop[0] = Math.min(crop[0], x);
        crop[1] = Math.min(crop[1], y);
        crop[2] = Math.max(crop[2], x + w);
        crop[3] = Math.max(crop[3], y + h);
      });
    });

    return crop;
  }

  /**
   * Copy the selected pixels before MuPDF releases the full page.
   * @param bitmap Page bitmap owned by the caller.
   * @param bounds Drawing and label positions on the page.
   * @returns A PNG with its page coordinates, or nothing for a blank crop.
   */
  private crop(bitmap: Pixmap, bounds: Rect): PageImage | undefined {
    const [x, y, x1, y1] = bitmap.getBounds();
    const left = Math.max(x, Math.floor(bounds[0]) - PADDING);
    // Keep the top margin tight to avoid clipping in the preceding paragraph.
    const top = Math.max(y, Math.floor(bounds[1]) - 1);
    const right = Math.min(x1, Math.ceil(bounds[2]) + PADDING);
    const bottom = Math.min(y1, Math.ceil(bounds[3]) + PADDING);
    const width = right - left;
    const height = bottom - top;

    if (width <= 0 || height <= 0) return;

    const crop = new mupdf.Pixmap(
      mupdf.ColorSpace.DeviceRGB,
      [0, 0, width, height],
      false,
    );

    try {
      const stride = bitmap.getStride();
      const rowBytes = width * 3;
      const source = bitmap.getPixels();
      const pixels = crop.getPixels();

      for (let row = 0; row < height; row++) {
        const start = (top - y + row) * stride + (left - x) * 3;

        pixels.set(source.subarray(start, start + rowBytes), row * rowBytes);
      }

      if (!pixels.some((channel) => channel < 245)) return;

      return {
        source: 'vector',
        bounds: [left, top, right, bottom],
        width,
        height,
        pngBase64: Buffer.from(crop.asPNG()).toString('base64'),
      };
    } finally {
      crop.destroy();
    }
  }
}
