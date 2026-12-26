import { Injectable } from '@nestjs/common';
import type { Prisma } from '../generated/prisma/client.js';

@Injectable()
export class DocumentImageRepository {
  /**
   * Retain matching image IDs and analysis, remove stale links and add new images.
   * @param fileId Original file ID.
   * @param images Unique candidates currently present in the PDF.
   * @param tx Transaction holding the parent file lock.
   */
  async sync(
    fileId: string,
    images: Prisma.DocumentImageCreateManyInput[],
    tx: Prisma.TransactionClient,
  ) {
    const hashes = images.map((image) => image.hash);

    await tx.documentImage.deleteMany({
      where: hashes.length ? { fileId, hash: { notIn: hashes } } : { fileId },
    });

    if (!images.length) return;

    await tx.documentImage.createMany({ data: images, skipDuplicates: true });
  }
}
