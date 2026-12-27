import { Injectable } from '@nestjs/common';
import { PrismaService } from '../database/prisma.service.js';
import type { Prisma } from '../generated/prisma/client.js';

// Keep ownership and storage details out of the public file response.
const fields = {
  id: true,
  folderId: true,
  name: true,
  contentType: true,
  size: true,
  uploadedAt: true,
  createdAt: true,
  updatedAt: true,
} as const;

@Injectable()
export class FileRepository {
  constructor(private readonly db: PrismaService) {}

  /**
   * Read only the extraction fields displayed by the preview.
   * @param fileId ID of the verified PDF owned by the caller.
   */
  previewPages(fileId: string) {
    return this.db.documentPage.findMany({
      where: { fileId },
      orderBy: { pageNumber: 'asc' },
      select: {
        pageNumber: true,
        text: true,
        images: true,
        tables: true,
        tableRows: {
          orderBy: [{ tableIndex: 'asc' }, { rowNumber: 'asc' }],
          select: { tableIndex: true, data: true },
        },
      },
    });
  }

  /**
   * Load each image and its saved analysis once for the file preview.
   * @param fileId ID of the verified PDF owned by the caller.
   */
  previewImages(fileId: string) {
    return this.db.documentImage.findMany({
      where: { fileId },
      select: {
        hash: true,
        width: true,
        height: true,
        s3Key: true,
        analysis: true,
      },
    });
  }

  /**
   * Reserves the name using the folder's case-insensitive unique index.
   * @param data Pending upload metadata and storage key.
   */
  create(data: Prisma.FileUncheckedCreateInput) {
    return this.db.file.create({ data, select: fields });
  }

  /**
   * Includes pending files so an interrupted upload can be verified or deleted.
   * @param userId Owner of the folder.
   * @param folderId Folder to list.
   */
  list(userId: string, folderId: string) {
    return this.db.file.findMany({
      where: { userId, folderId },
      select: fields,
      orderBy: { createdAt: 'desc' },
    });
  }

  /**
   * Loads the stored key for internal S3 operations.
   * @param userId Owner of the file.
   * @param folderId Containing folder.
   * @param id File to load.
   */
  find(userId: string, folderId: string, id: string) {
    return this.db.file.findUnique({
      where: { id, userId, folderId },
      select: { ...fields, s3Key: true },
    });
  }

  /**
   * Only the first successful confirmation sets the upload timestamp.
   * @param userId Owner of the file.
   * @param folderId Containing folder.
   * @param id Verified file.
   */
  async complete(userId: string, folderId: string, id: string) {
    const where = { id, userId, folderId };

    await this.db.file.updateMany({
      where: { ...where, uploadedAt: null },
      data: { uploadedAt: new Date() },
    });

    return this.db.file.findUniqueOrThrow({ where, select: fields });
  }

  /**
   * Changes the display name without moving the S3 object.
   * @param userId Owner of the file.
   * @param folderId Containing folder.
   * @param id File to rename.
   * @param name New display name.
   */
  rename(userId: string, folderId: string, id: string, name: string) {
    return this.db.file.update({
      where: { id, userId, folderId },
      data: { name },
      select: fields,
    });
  }

  /**
   * Removes the record after S3 deletion succeeds.
   * @param userId Owner of the file.
   * @param folderId Containing folder.
   * @param id File to delete.
   */
  remove(userId: string, folderId: string, id: string) {
    return this.db.file.delete({ where: { id, userId, folderId } });
  }
}
