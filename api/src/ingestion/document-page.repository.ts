import { Injectable } from '@nestjs/common';
import type { Prisma } from '../generated/prisma/client.js';

@Injectable()
export class DocumentPageRepository {
  /**
   * Serialize replacements for this file and cascade removal of old table rows.
   * @param fileId Original file ID.
   * @param pages New page records with preassigned IDs.
   * @param tx Transaction shared with image and row persistence.
   */
  async replace(
    fileId: string,
    pages: Prisma.DocumentPageCreateManyInput[],
    tx: Prisma.TransactionClient,
  ) {
    // Concurrent completions must not interleave deletion and insertion.
    // Using Row level lock, the lock will release in our ingestion.service.ts
    await tx.$queryRaw`SELECT id FROM files WHERE id = ${fileId}::uuid FOR UPDATE`;

    await tx.documentPage.deleteMany({ where: { fileId } });

    await tx.documentPage.createMany({ data: pages });
  }
}
