import { Injectable } from '@nestjs/common';
import { createHash } from 'node:crypto';
import type { ExtractedPage } from './ingestion.types.js';

type PageImage = ExtractedPage['images'][number];

@Injectable()
export class ImageProcessingService {
  /**
   * Mark each image placement and select one copy per PNG for this document.
   * @param pages Extracted pages in document order, including mixed text and images.
   * @returns Unique candidates keyed by the SHA-256 digest of their PNG bytes.
   */
  process(pages: ExtractedPage[]) {
    const candidates = new Map<string, PageImage>();

    for (const page of pages) {
      for (const image of page.images) {
        const hash = createHash('sha256')
          .update(image.pngBase64, 'base64')
          .digest('hex');

        image.hash = hash;

        // A thumbnail must not suppress a larger placement of the same image.
        if (this.isSmallImage(page, image)) {
          image.status = 'filtered';
          continue;
        }

        if (candidates.has(hash)) {
          image.status = 'duplicate';
          continue;
        }

        image.status = 'candidate';
        candidates.set(hash, image);
      }
    }

    return candidates;
  }

  /**
   * Skip small icons and logos while retaining wide text strips and full-page scans.
   * @param page Page containing the image.
   * @param image Image with its displayed bounds and original pixel dimensions.
   */
  private isSmallImage(page: ExtractedPage, image: PageImage) {
    const [left, top, right, bottom] = page.bounds;
    const [x0, y0, x1, y1] = image.bounds;

    const pageArea = (right - left) * (bottom - top);
    const width = x1 - x0;
    const height = y1 - y0;

    if (width <= 0 || height <= 0) return true;

    const tinyBitmap = Math.max(image.width, image.height) <= 32;
    const smallPlacement = Math.max(width, height) <= 48;

    return width * height < pageArea * 0.01 && (tinyBitmap || smallPlacement);
  }
}
