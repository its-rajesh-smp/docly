import { Injectable } from '@nestjs/common';
import type { Prisma } from '../generated/prisma/client.js';
import { S3Service } from '../storage/s3.service.js';
import { DocumentImageRepository } from './document-image.repository.js';
import type { ExtractedPage } from './ingestion.types.js';

@Injectable()
export class DocumentImageService {
  constructor(
    private readonly repository: DocumentImageRepository,
    private readonly s3: S3Service,
  ) {}

  /**
   * Write each unique PNG before opening the database transaction.
   * @param fileId Original file ID.
   * @param key Original PDF object key.
   * @param pages Pages with hashed and classified image placements.
   * @returns Metadata for the successfully stored images.
   */
  async upload(fileId: string, key: string, pages: ExtractedPage[]) {
    const images: Prisma.DocumentImageCreateManyInput[] = [];

    for (const page of pages) {
      for (const image of page.images) {
        if (image.status !== 'candidate' || !image.hash) continue;

        const { hash, width, height } = image;
        const s3Key = `${key}/images/${hash}.png`;
        const bytes = Buffer.from(image.pngBase64, 'base64');

        await this.s3.write(s3Key, bytes, 'image/png');

        images.push({ fileId, hash, s3Key, width, height });
      }
    }

    return images;
  }

  /**
   * Reconcile stored metadata without overwriting existing analysis.
   * @param fileId Original file ID.
   * @param images Uploaded image records.
   * @param tx Transaction shared with page replacement.
   */
  sync(
    fileId: string,
    images: Prisma.DocumentImageCreateManyInput[],
    tx: Prisma.TransactionClient,
  ) {
    return this.repository.sync(fileId, images, tx);
  }
}
