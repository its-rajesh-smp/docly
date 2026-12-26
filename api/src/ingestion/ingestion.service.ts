import { Injectable } from '@nestjs/common';
import mupdf, { type Page, type Pixmap, type StructuredText } from 'mupdf';
import type { ExtractedPage, ExtractionOptions } from './ingestion.types.js';
import { extractTables } from './utils/ingestion.util.js';

@Injectable()
export class IngestionService {
  /**
   * Extract a PDF sequentially without storage or database side effects.
   * @param bytes Original PDF contents.
   * @param options Opt into PNG data only when needed to limit memory usage.
   * @returns JSON-compatible pages in document order.
   * @throws When MuPDF cannot read the document or a password is required.
   */
  extractPdf(bytes: Uint8Array, options: ExtractionOptions = {}) {
    // Opens the PDF using MuPDF.
    const document = mupdf.Document.openDocument(bytes, 'application/pdf');

    try {
      // Rejects password-protected PDFs.
      if (document.needsPassword()) {
        throw new Error('Password-protected PDFs are unsupported');
      }

      // Gets the total page count.
      const pageCount = document.countPages();
      const pages: ExtractedPage[] = [];

      for (let index = 0; index < pageCount; index++) {
        const page = document.loadPage(index);

        try {
          // Processes each page sequentially using extractPage().
          pages.push(this.extractPage(page, index + 1, options));
        } finally {
          // Releases memory after processing each page.
          page.destroy();
        }
      }

      return { pageCount, pages };
    } finally {
      // Releases memory after processing each page.
      document.destroy();
    }
  }

  /**
   * Read text, image placements and vector bounds in page coordinates.
   * @param page Open MuPDF page.
   * @param pageNumber One-based page number for citations.
   * @param options Optional image and page rendering settings.
   *
   */
  private extractPage(
    page: Page,
    pageNumber: number,
    options: ExtractionOptions,
  ): ExtractedPage {
    // Asking mupdf to preserve images, vectors, whitespaces etc...
    const content = page.toStructuredText(
      'preserve-images,vectors,preserve-whitespace,preserve-ligatures,preserve-spans',
    );

    try {
      const text = content.asText();

      /*
      Converts MuPDF's internal representation into JSON and filters out everything except text blocks.
      Each block contains:
        Text Block
        ├── Bounding box
        └── Lines
          ├── Text
          ├── Coordinates
          ├── Font name
          ├── Font size
          └── Font weight
      */
      const textBlocks = this.readTextBlocks(content);
      const tables = extractTables(page);

      const images: ExtractedPage['images'] = [];
      const vectors: ExtractedPage['vectors'] = [];

      /*
      content.asJSON() doesn't provide all the information MuPDF has extracted.
      walk() is a MuPDF method that traverses the extracted content of a page and calls specific functions when it encounters different elements.
      */
      content.walk({
        //  - onImageBlock — Extract images, dimensions and coordinates.
        onImageBlock: (bounds, _transform, image) => {
          try {
            const pngBase64 = options.includeImageData
              ? this.encodePng(image.toPixmap())
              : undefined;

            images.push({
              bounds,
              width: image.getWidth(),
              height: image.getHeight(),
              pngBase64,
            });
          } finally {
            image.destroy();
          }
        },

        //  - onVector — Extract vector boundaries, colors and drawing properties.
        onVector: (bounds, flags, color) => {
          vectors.push({ bounds, color, ...flags });
        },
      });

      if (tables.length) {
        console.log(JSON.stringify({ pageNumber, tables }));
      }

      const result: ExtractedPage = {
        pageNumber,
        bounds: page.getBounds(),
        text,
        textBlocks,
        tables,
        images,
        vectors,
        needsOcr: !text.trim() && images.length > 0,
      };

      if (options.renderPages) {
        const pixmap = page.toPixmap(
          mupdf.Matrix.identity,
          mupdf.ColorSpace.DeviceRGB,
          false,
        );
        result.pngBase64 = this.encodePng(pixmap);
      }

      return result;
    } finally {
      content.destroy();
    }
  }

  /**
   * Keep the native text layout and font information for later processing.
   * @param content Structured page data from MuPDF.
   */
  private readTextBlocks(content: StructuredText) {
    type TextBlock = ExtractedPage['textBlocks'][number];
    type Block = TextBlock | { type: 'image' | 'vector' };

    const data = JSON.parse(content.asJSON()) as { blocks: Block[] };

    return data.blocks.filter(
      (block): block is TextBlock => block.type === 'text',
    );
  }

  /**
   * Encode a temporary bitmap and release its WebAssembly memory.
   * @param pixmap Bitmap owned by this method.
   */
  private encodePng(pixmap: Pixmap) {
    try {
      return Buffer.from(pixmap.asPNG()).toString('base64');
    } finally {
      pixmap.destroy();
    }
  }
}
