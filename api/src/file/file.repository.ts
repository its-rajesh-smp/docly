import { Injectable } from '@nestjs/common';
import { PrismaService } from '../database/prisma.service.js';
import type { Prisma } from '../generated/prisma/client.js';

const versionFields = {
  id: true,
  fileId: true,
  folderId: true,
  version: true,
  isActive: true,
  contentType: true,
  size: true,
  uploadedAt: true,
  createdAt: true,
  updatedAt: true,
  file: { select: { name: true } },
} as const;

export type FileVersionWithFile = Prisma.FileVersionGetPayload<{
  select: typeof versionFields;
}>;

const fileWithLatestVersion = {
  id: true,
  // Pending uploads also reserve a version number.
  versions: {
    orderBy: { version: 'desc' },
    take: 1,
    select: { version: true },
  },
} as const;

type NewVersion = {
  id: string;
  userId: string;
  folderId: string;
  fileId: string;
  version: number;
  s3Key: string;
  size: number;
  contentType: string;
};

@Injectable()
export class FileRepository {
  constructor(private readonly db: PrismaService) {}

  /**
   * Reads the stored summary of a completed active version.
   * @param userId ID of the file owner.
   * @param folderId ID of the containing folder.
   * @param fileId ID of the requested file.
   */
  findSummary(userId: string, folderId: string, fileId: string) {
    return this.db.fileVersion.findFirst({
      where: {
        userId,
        folderId,
        fileId,
        isActive: true,
        uploadedAt: { not: null },
      },
      select: { summary: true, file: { select: { name: true } } },
    });
  }

  /**
   * Runs the callback in a single transaction and rolls back if it throws.
   * @param work Callback that receives the shared transaction client.
   */
  transaction<T>(work: (tx: Prisma.TransactionClient) => Promise<T>) {
    return this.db.$transaction(work, { timeout: 30000 });
  }

  /**
   * Checks whether another request completed the upload during processing.
   * @param userId Owner of the upload.
   * @param fileId Parent shared by all versions.
   * @param versionId Pending version being verified.
   * @param tx Transaction used to read the version before activation.
   * @returns The completed version on retry, otherwise null.
   */
  findCompletedVersion(
    userId: string,
    fileId: string,
    versionId: string,
    tx: Prisma.TransactionClient,
  ) {
    return tx.fileVersion.findFirst({
      where: { id: versionId, fileId, userId, uploadedAt: { not: null } },
      select: versionFields,
    });
  }

  /**
   * Lists active versions in the user's folder, newest first.
   * @param userId ID of the signed-in user.
   * @param folderId ID of the containing folder.
   */
  listActiveVersions(userId: string, folderId: string) {
    return this.db.fileVersion.findMany({
      where: { userId, folderId, isActive: true },
      select: versionFields,
      orderBy: { createdAt: 'desc' },
    });
  }

  /**
   * Loads a version and its S3 key only when the owner, folder and file all match.
   * @param userId ID of the signed-in user.
   * @param folderId ID of the containing folder.
   * @param fileId ID shared by all versions of the file.
   * @param versionId ID of the specific file version.
   */
  findVersion(
    userId: string,
    folderId: string,
    fileId: string,
    versionId: string,
  ) {
    return this.db.fileVersion.findUnique({
      where: { id: versionId, userId, folderId, fileId },
      select: { ...versionFields, s3Key: true },
    });
  }

  /**
   * Returns the file ID if it belongs to the user's folder, otherwise null.
   * @param userId ID of the signed-in user.
   * @param folderId ID of the containing folder.
   * @param fileId ID shared by all versions of the file.
   */
  findFile(userId: string, folderId: string, fileId: string) {
    return this.db.file.findUnique({
      where: { id: fileId, userId, folderId },
      select: { id: true },
    });
  }

  /**
   * Finds another file with the proposed name in the same folder, ignoring case.
   * @param userId ID of the signed-in user.
   * @param folderId ID of the containing folder.
   * @param fileId ID shared by all versions of the file.
   * @param name Proposed file name.
   */
  findNameConflict(
    userId: string,
    folderId: string,
    fileId: string,
    name: string,
  ) {
    return this.db.file.findFirst({
      where: {
        userId,
        folderId,
        id: { not: fileId },
        name: { equals: name, mode: 'insensitive' },
      },
      select: { id: true },
    });
  }

  /**
   * Updates the file's display name without changing its version keys.
   * @param userId ID of the signed-in user.
   * @param folderId ID of the containing folder.
   * @param fileId ID shared by all versions of the file.
   * @param name Proposed file name.
   */
  rename(userId: string, folderId: string, fileId: string, name: string) {
    return this.db.file.update({
      where: { id: fileId, userId, folderId },
      data: { name },
      select: { id: true, folderId: true, name: true },
    });
  }

  /**
   * Loads every version's S3 key so the caller can remove stored objects.
   * @param userId ID of the signed-in user.
   * @param folderId ID of the containing folder.
   * @param fileId ID shared by all versions of the file.
   */
  findFileWithStorageKeys(userId: string, folderId: string, fileId: string) {
    return this.db.file.findUnique({
      where: { id: fileId, userId, folderId },
      select: { versions: { select: { s3Key: true } } },
    });
  }

  /**
   * Deletes the file record and its dependent versions from the database.
   * @param userId ID of the signed-in user.
   * @param folderId ID of the containing folder.
   * @param fileId ID shared by all versions of the file.
   */
  async remove(userId: string, folderId: string, fileId: string) {
    await this.db.file.delete({ where: { id: fileId, userId, folderId } });
  }

  /**
   * Finds a replacement target whose active version matches the requested content type.
   * @param userId ID of the signed-in user.
   * @param folderId ID of the containing folder.
   * @param id ID of the file to replace.
   * @param contentType Required MIME type of the active version.
   * @param tx Optional transaction shared with the caller.
   */
  findReplacement(
    userId: string,
    folderId: string,
    id: string,
    contentType: string,
    tx: Prisma.TransactionClient = this.db,
  ) {
    return tx.file.findFirst({
      where: {
        userId,
        folderId,
        id,
        versions: { some: { isActive: true, contentType } },
      },
      select: fileWithLatestVersion,
    });
  }

  /**
   * Looks up a file by case-insensitive name and includes its latest version number.
   * @param userId ID of the signed-in user.
   * @param folderId ID of the containing folder.
   * @param name File name within the folder.
   * @param tx Optional transaction shared with the caller.
   */
  findByName(
    userId: string,
    folderId: string,
    name: string,
    tx: Prisma.TransactionClient = this.db,
  ) {
    return tx.file.findFirst({
      where: { userId, folderId, name: { equals: name, mode: 'insensitive' } },
      select: fileWithLatestVersion,
    });
  }

  /**
   * Creates the logical file that subsequent versions will share.
   * @param userId ID of the signed-in user.
   * @param folderId ID of the containing folder.
   * @param name File name within the folder.
   * @param tx Optional transaction shared with the caller.
   */
  createFile(
    userId: string,
    folderId: string,
    name: string,
    tx: Prisma.TransactionClient = this.db,
  ) {
    return tx.file.create({
      data: { userId, folderId, name },
      select: { id: true },
    });
  }

  /**
   * Stores a pending upload and returns its version details with the file name.
   * @param data Pending version details, including the S3 key.
   * @param tx Optional transaction shared with the caller.
   */
  createVersion(data: NewVersion, tx: Prisma.TransactionClient = this.db) {
    return tx.fileVersion.create({ data, select: versionFields });
  }

  /**
   * Returns the active version's ID and sequence number, or null if none is active.
   * @param userId ID of the signed-in user.
   * @param fileId ID shared by all versions of the file.
   * @param tx Optional transaction shared with the caller.
   */
  findActiveVersion(
    userId: string,
    fileId: string,
    tx: Prisma.TransactionClient = this.db,
  ) {
    return tx.fileVersion.findFirst({
      where: { userId, fileId, isActive: true },
      select: { id: true, version: true },
    });
  }

  /**
   * Clears the active flag while preserving the version in the file history.
   * @param userId ID of the signed-in user.
   * @param id ID of the version to update.
   * @param tx Optional transaction shared with the caller.
   */
  deactivateVersion(
    userId: string,
    id: string,
    tx: Prisma.TransactionClient = this.db,
  ) {
    return tx.fileVersion.update({
      where: { id, userId },
      data: { isActive: false },
    });
  }

  /**
   * Saves the version's overview and completion state in the same write.
   * @param userId ID of the signed-in user.
   * @param id ID of the version to update.
   * @param isActive Whether the completed version becomes active.
   * @param summary Generated document overview, or null when unavailable.
   * @param tx Optional transaction shared with the caller.
   */
  completeVersion(
    userId: string,
    id: string,
    isActive: boolean,
    summary: string | null,
    tx: Prisma.TransactionClient = this.db,
  ) {
    return tx.fileVersion.update({
      where: { id, userId },
      select: versionFields,
      data: { uploadedAt: new Date(), isActive, summary },
    });
  }
}
