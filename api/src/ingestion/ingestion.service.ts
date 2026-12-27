import { Injectable } from '@nestjs/common';
import { PrismaService } from '../database/prisma.service.js';
import { DocumentEmbeddingService } from './document-embedding.service.js';
import { TextChunkingService } from './text-chunking.service.js';
import { DocumentImageService } from './document-image.service.js';
import { DocumentPageService } from './document-page.service.js';
import { DocumentTableRowService } from './document-table-row.service.js';
import mupdf, { type Page, type Pixmap, type StructuredText } from 'mupdf';
import type { ExtractedPage } from './ingestion.types.js';
import { ImageProcessingService } from './image-processing.service.js';
import { ImageChunkingService } from './image-chunking.service.js';
import { TableAnalysisService } from './table-analysis.service.js';
import { TableChunkingService } from './table-chunking.service.js';
import { VectorImageService } from './vector-image.service.js';
import { extractTables } from './utils/ingestion.util.js';

@Injectable()
export class IngestionService {
  constructor(
    private readonly imageProcessing: ImageProcessingService,
    private readonly db: PrismaService,
    private readonly documentPages: DocumentPageService,
    private readonly documentImages: DocumentImageService,
    private readonly tableRows: DocumentTableRowService,
    private readonly vectorImages: VectorImageService,
    private readonly textChunking: TextChunkingService,
    private readonly documentEmbeddings: DocumentEmbeddingService,
    private readonly imageChunking: ImageChunkingService,
    private readonly tableAnalysis: TableAnalysisService,
    private readonly tableChunking: TableChunkingService,
  ) {}

  /**
   * Save the PDF, analyze its images and tables, then embed all three content types.
   * This keeps network calls to Gemini outside the database transaction.
   * @param fileId Original file ID.
   * @param key Verified PDF object key.
   * @param pages Extracted pages with deduplicated images.
   * @throws If storage fails or the database transaction rolls back.
   */
  async store(fileId: string, key: string, pages: ExtractedPage[]) {
    const chunks = this.textChunking.chunk(pages);
    const images = await this.documentImages.upload(fileId, key, pages);

    const { textRecords, pageIds } = await this.db.$transaction(
      async (tx) => {
        const stored = await this.documentPages.deleteExistingAndCreate(
          fileId,
          pages,
          tx,
        );

        await this.documentImages.sync(fileId, images, tx);
        await this.tableRows.save(stored, tx);

        const textRecords = await this.documentEmbeddings.saveText(
          fileId,
          chunks,
          tx,
        );

        return { textRecords, pageIds: stored.map(({ pageId }) => pageId) };
      },
      { timeout: 30000 },
    );

    const firstPageId = pageIds[0];

    if (!firstPageId) return;

    const analyzed = images.length
      ? await this.documentImages.analyze(fileId, pages)
      : [];

    await this.tableAnalysis.analyze(pages, pageIds);

    const imageChunks = this.imageChunking.chunk(pages, analyzed);
    const tableChunks = this.tableChunking.chunk(pages);
    const additional = await this.documentEmbeddings.saveImagesAndTables(
      fileId,
      firstPageId,
      { images: imageChunks, tables: tableChunks },
      textRecords.length,
    );

    await this.documentEmbeddings.generate([...textRecords, ...additional]);
  }

  /**
   * Extract a PDF sequentially without storage or database side effects.
   * @param bytes Original PDF contents.
   * @returns JSON-compatible pages in document order.
   * @throws When MuPDF cannot read the document or a password is required.
   */
  extractPdf(bytes: Uint8Array) {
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
          pages.push(this.extractPage(page, index + 1));
        } finally {
          // Releases memory after processing each page.
          page.destroy();
        }
      }

      this.imageProcessing.process(pages);

      return { pageCount, pages };
    } finally {
      // Releases memory after processing each page.
      document.destroy();
    }
  }

  /**
   * Read the page and turn groups of vector drawings into images with their labels.
   * @param page Open MuPDF page.
   * @param pageNumber One-based page number for citations.
   */
  private extractPage(page: Page, pageNumber: number): ExtractedPage {
    // Asking mupdf to preserve images, vectors, whitespaces etc...
    const content = page.toStructuredText(
      'preserve-images,vectors,preserve-whitespace,preserve-ligatures',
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
            const pngBase64 = this.encodePng(image.toPixmap());

            images.push({
              source: 'embedded',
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
      };

      const pixmap = page.toPixmap(
        mupdf.Matrix.identity,
        mupdf.ColorSpace.DeviceRGB,
        false,
      );

      try {
        const drawings = this.vectorImages.extract(result, pixmap);

        drawings.forEach((drawing) => images.push(drawing));
        result.pngBase64 = Buffer.from(pixmap.asPNG()).toString('base64');
      } finally {
        pixmap.destroy();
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
