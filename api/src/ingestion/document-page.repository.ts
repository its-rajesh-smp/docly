import { Injectable } from '@nestjs/common';
import { PrismaService } from '../database/prisma.service.js';
import type { Prisma } from '../generated/prisma/client.js';

@Injectable()
export class DocumentPageRepository {
  constructor(private readonly db: PrismaService) {}

  /**
   * Save table summaries only if a newer extraction hasn't replaced this page.
   * @param pageId ID assigned when the PDF was extracted.
   * @param tables Original table positions with summaries and any suggested headings.
   */
  saveTableAnalysis(pageId: string, tables: Prisma.InputJsonArray) {
    return this.db.documentPage.updateMany({
      where: { id: pageId },
      data: { tables },
    });
  }

  /**
   * Save the full page set, replacing any previous pages and their table rows.
   * @param fileId Original file ID.
   * @param pages New page records with preassigned IDs.
   * @param tx Transaction shared with image and row persistence.
   */
  async deleteExistingAndCreate(
    fileId: string,
    pages: Prisma.DocumentPageCreateManyInput[],
    tx: Prisma.TransactionClient,
  ) {
    // Concurrent completions must not interleave deletion and insertion.
    // PostgreSQL releases the row lock when the ingestion transaction ends.
    await tx.$queryRaw`SELECT id FROM files WHERE id = ${fileId}::uuid FOR UPDATE`;

    await this.remove(fileId, tx);

    await this.create(pages, tx);
  }

  /**
   * Remove any previous pages and their dependent table rows.
   * @param fileId Original file ID.
   * @param tx Transaction holding the file lock.
   */
  private async remove(fileId: string, tx: Prisma.TransactionClient) {
    await tx.documentPage.deleteMany({ where: { fileId } });
  }

  /**
   * Insert the newly extracted pages in one batch.
   * @param pages Page records with preassigned IDs.
   * @param tx Transaction holding the file lock.
   */
  private async create(
    pages: Prisma.DocumentPageCreateManyInput[],
    tx: Prisma.TransactionClient,
  ) {
    await tx.documentPage.createMany({ data: pages });
  }
}
