import { Injectable } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import type { Prisma } from '../generated/prisma/client.js';
import { DocumentPageRepository } from './document-page.repository.js';
import type { ExtractedPage } from './ingestion.types.js';

@Injectable()
export class DocumentPageService {
  constructor(private readonly repository: DocumentPageRepository) {}

  /**
   * Save Gemini's suggestions alongside the table positions without changing any cells.
   * @param pageId ID of the page from this extraction.
   * @param page Page containing the analyzed tables.
   */
  saveTableAnalysis(pageId: string, page: ExtractedPage) {
    return this.repository.saveTableAnalysis(pageId, this.tableMetadata(page));
  }

  /**
   * Keep the original rows in document_table_rows and store the remaining fields on the page.
   * @param page Page whose tables are being saved.
   */
  private tableMetadata(page: ExtractedPage) {
    return page.tables.map(({ rows: _rows, ...metadata }) => metadata);
  }

  /**
   * Save all extracted pages, replacing any previous extraction for this file.
   * @param fileId Original file ID.
   * @param pages Extracted pages in document order.
   * @param tx Transaction shared by the extraction.
   * @returns Page IDs paired with the source tables for row insertion.
   */
  async deleteExistingAndCreate(
    fileId: string,
    pages: ExtractedPage[],
    tx: Prisma.TransactionClient,
  ) {
    const records = pages.map((page) => {
      const images = page.images.map(
        ({ hash, source, bounds, width, height, status }) => ({
          hash,
          source,
          bounds,
          width,
          height,
          status,
        }),
      );

      return {
        id: randomUUID(),
        fileId,
        pageNumber: page.pageNumber,
        bounds: page.bounds,
        text: page.text,
        textBlocks: page.textBlocks,
        vectors: page.vectors,
        images,
        tables: this.tableMetadata(page),
      };
    });

    await this.repository.deleteExistingAndCreate(fileId, records, tx);

    return records.map(({ id }, index) => ({
      pageId: id,
      tables: pages[index].tables,
    }));
  }
}
