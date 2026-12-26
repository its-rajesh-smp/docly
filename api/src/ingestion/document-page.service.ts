import { Injectable } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import type { Prisma } from '../generated/prisma/client.js';
import { DocumentPageRepository } from './document-page.repository.js';
import type { ExtractedPage } from './ingestion.types.js';

@Injectable()
export class DocumentPageService {
  constructor(private readonly repository: DocumentPageRepository) {}

  /**
   * Replace page metadata without duplicating image bytes or table values.
   * @param fileId Original file ID.
   * @param pages Extracted pages in document order.
   * @param tx Transaction shared by the extraction.
   * @returns Page IDs paired with the source tables for row insertion.
   */
  async replace(
    fileId: string,
    pages: ExtractedPage[],
    tx: Prisma.TransactionClient,
  ) {
    const records = pages.map((page) => {
      const images = page.images.map(
        ({ hash, bounds, width, height, status }) => ({
          hash,
          bounds,
          width,
          height,
          status,
        }),
      );

      const tables = page.tables.map(
        ({ bounds, columnBoundaries, rowBoundaries, cellBounds }) => ({
          bounds,
          columnBoundaries,
          rowBoundaries,
          cellBounds,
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
        tables,
      };
    });

    await this.repository.replace(fileId, records, tx);

    return records.map(({ id }, index) => ({
      pageId: id,
      tables: pages[index].tables,
    }));
  }
}
