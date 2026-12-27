import { Injectable } from '@nestjs/common';
import { PrismaService } from '../database/prisma.service.js';
import type { Prisma } from '../generated/prisma/client.js';
import type { ImageAnalysis } from './ingestion.types.js';

@Injectable()
export class DocumentImageRepository {
  constructor(private readonly db: PrismaService) {}

  /**
   * Look up saved results so reprocessing can reuse them for unchanged images.
   * @param fileId The PDF that owns the images.
   */
  findAnalyses(fileId: string) {
    return this.db.documentImage.findMany({
      where: { fileId },
      select: { id: true, hash: true, analysis: true },
    });
  }

  /**
   * Save the result only if this image still exists after the Gemini request.
   * @param id Database ID of the image we sent to Gemini.
   * @param analysis Description and text extracted from the image.
   */
  saveAnalysis(id: string, analysis: ImageAnalysis) {
    return this.db.documentImage.updateMany({
      where: { id },
      data: { analysis },
    });
  }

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
