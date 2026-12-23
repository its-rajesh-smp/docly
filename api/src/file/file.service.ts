import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { v4 as uuidv4 } from 'uuid';
import { PrismaService } from '../database/prisma.service.js';
import { FolderService } from '../folder/folder.service.js';
import type { Prisma } from '../generated/prisma/client.js';
import { RagService } from '../rag/rag.service.js';
import { S3Service } from '../storage/s3.service.js';
import type { UploadFileDto } from './file.dto.js';
import { storeChunks } from './store-chunks.js';

// Keep the logical file ID stable across uploads. Only storage actions need a version ID.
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

type FileVersionWithFile = Prisma.FileVersionGetPayload<{
  select: typeof versionFields;
}>;

function mapFileVersionToResponse(version: FileVersionWithFile) {
  return {
    id: version.fileId,
    versionId: version.id,
    folderId: version.folderId,
    name: version.file.name,
    version: version.version,
    size: version.size,
    contentType: version.contentType,
    isActive: version.isActive,
    uploadedAt: version.uploadedAt,
    createdAt: version.createdAt,
    updatedAt: version.updatedAt,
  };
}

@Injectable()
export class FileService {
  constructor(
    private readonly db: PrismaService,
    private readonly s3: S3Service,
    private readonly rag: RagService,
    private readonly folder: FolderService,
  ) {}

  /**
   * Upload a file for the specified user and folder, creating a new file version in the database and uploading the file to S3.
   * @param userId
   * @param folderId
   * @param dto
   * @returns
   */
  async upload(userId: string, folderId: string, dto: UploadFileDto) {
    // Ensure the folder exists before proceeding with the upload.
    await this.folder.assertExists(userId, folderId);

    const versionId = uuidv4();
    const s3Key = this.s3.key(userId, folderId, versionId);
    const signed = await this.s3.upload(s3Key, dto);

    const version = await this.db.$transaction(async (tx) => {
      // Resolve the target file for the upload, either by finding an existing file to replace or creating a new file record.
      const { fileId, nextVersion } = await this.resolveUploadTarget(
        tx,
        userId,
        folderId,
        dto,
      );

      // Create a new file version record in the database, linking it to the resolved file ID and the generated S3 key.
      return tx.fileVersion.create({
        data: {
          id: versionId,
          userId,
          folderId,
          fileId,
          version: nextVersion,
          s3Key,
          size: dto.size,
          contentType: dto.contentType,
        },
        select: versionFields,
      });
    });

    return { file: mapFileVersionToResponse(version), ...signed };
  }

  /**
   * List all files in a folder for the specified user, returning only the active version of each file.
   * @param userId
   * @param folderId
   * @returns
   */
  async list(userId: string, folderId: string) {
    await this.folder.assertExists(userId, folderId);

    const activeVersions = await this.db.fileVersion.findMany({
      where: {
        userId,
        folderId,
        isActive: true,
      },
      select: versionFields,
      orderBy: { createdAt: 'desc' },
    });

    return activeVersions.map(mapFileVersionToResponse);
  }

  /**
   * Complete the upload process for a file version, confirming the upload with S3 and processing the file with RAG to extract rows, tables, and a summary.
   * @param userId
   * @param id
   * @returns
   */
  async complete(userId: string, id: string) {
    const { s3Key, ...version } = await this.findVersionOrThrow(userId, id);

    // If the file version has already been marked as uploaded, we can return it directly without reprocessing.
    if (version.uploadedAt) {
      return mapFileVersionToResponse(version);
    }

    await this.s3.confirm(s3Key, version);

    // Process the file with RAG to extract rows, tables, and a summary.
    // [NOTE]: This is a synchronous operation that may take some time, depending on the size and complexity of the file.
    // [NOTE]: We should consider moving this to a background job queue in the future.
    const { rows, summary, tables } = await this.rag.process(
      s3Key,
      version.contentType,
    );
    const { fileId, folderId } = version;

    return this.db.$transaction(
      async (tx) => {
        const previous = await tx.fileVersion.findFirst({
          where: { fileId, isActive: true },
          select: { id: true, version: true },
        });

        // Keep the newest completed version active.
        const isActive = !previous || previous.version < version.version;

        // If there is a previous active version, we mark it as inactive and mark any chat messages that reference it as outdated.
        if (isActive && previous) {
          await tx.fileVersion.update({
            where: { id: previous.id },
            data: { isActive: false },
          });

          await tx.chatMessage.updateMany({
            where: {
              userId,
              folderId,
              role: 'AI',
              sourceFileIds: { has: fileId },
            },
            data: { isOutdated: true },
          });
        }

        // Update the file version record to mark it as uploaded, set its active status, and store the extracted summary.
        const completed = await tx.fileVersion.update({
          where: { id, userId },
          select: versionFields,
          data: {
            uploadedAt: new Date(),
            isActive,
            summary,
          },
        });

        // Store the extracted rows and tables in the database, linking them to the file version.
        // [NOTE]: This works synchronously with the transaction to ensure that the extracted data is only stored if the file version is successfully marked as uploaded.
        // [NOTE]: We need to move this piece out to a background processing.
        await storeChunks(tx, { id, userId, folderId }, { rows, tables });

        return mapFileVersionToResponse(completed);
      },
      { timeout: 120000 },
    );
  }

  /**
   * Create a download URL for a completed file version.
   * @param userId The owner of the file.
   * @param versionId The version to download.
   */
  async download(userId: string, versionId: string) {
    const version = await this.findVersionOrThrow(userId, versionId);

    if (!version.uploadedAt) {
      throw new ConflictException('Upload is pending');
    }

    return this.s3.download(version.s3Key, version.file.name);
  }

  /**
   * Rename a file for the specified user and file ID, ensuring no name conflicts within the same folder.
   * @param userId
   * @param fileId
   * @param name
   * @returns
   */
  async rename(userId: string, fileId: string, name: string) {
    const file = await this.db.file.findUnique({
      where: { id: fileId, userId },
      select: { folderId: true },
    });

    if (!file) throw new NotFoundException('File not found');

    // [NOTE]: We should implement a slug based naming system to avoid conflicts and ensure unique names within a folder.
    // For now, we check for conflicts manually.
    const conflict = await this.db.file.findFirst({
      where: {
        userId,
        folderId: file.folderId,
        id: { not: fileId },
        name: { equals: name, mode: 'insensitive' },
      },
      select: { id: true },
    });

    if (conflict)
      throw new ConflictException('A document with that name already exists.');

    return this.db.file.update({
      where: { id: fileId, userId },
      data: { name },
      select: { id: true, folderId: true, name: true },
    });
  }

  /**
   * Remove a file and all its versions, embeddings, extracted rows, and related chat messages.
   * @param userId
   * @param fileId
   */
  async remove(userId: string, fileId: string) {
    const file = await this.db.file.findUnique({
      where: { id: fileId, userId },
      select: {
        id: true,
        folderId: true,
        versions: { select: { s3Key: true } },
      },
    });

    if (!file) throw new NotFoundException('File not found');

    // Remove all versions from S3 and RAG storage.
    for (const { s3Key } of file.versions) {
      await this.rag.remove(s3Key);
      await this.s3.remove(s3Key);
    }

    await this.db.$transaction(async (tx) => {
      /**
       *  Mark all chat messages that reference this file as outdated.
       * [NOTE] This is a soft delete. The messages remain in the database for auditing purposes, but they are no longer considered valid for AI responses.
       * [NOTE] We are not updating the `sourceFileIds` array to remove the deleted file ID, because that would require a more complex query and could lead to race conditions. Instead, we rely on the `isOutdated` flag to indicate that the message is no longer valid.
       */
      await tx.chatMessage.updateMany({
        where: {
          userId,
          folderId: file.folderId,
          sourceFileIds: { has: file.id },
        },
        data: { isOutdated: true },
      });

      /**
       * Delete the file and all its versions. This will also cascade to delete all related embeddings, extracted rows, and other related data due to foreign key constraints in the database schema.
       */
      await tx.file.delete({ where: { id: fileId, userId } });
    });
  }

  /**
   * Find a file version by user ID and version ID, throwing a NotFoundException if it does not exist.
   * @param userId
   * @param id
   * @returns
   */
  private async findVersionOrThrow(userId: string, id: string) {
    const version = await this.db.fileVersion.findUnique({
      where: { id, userId },
      select: { ...versionFields, s3Key: true },
    });
    if (!version) throw new NotFoundException('File not found');
    return version;
  }

  /**
   * Resolve the target file for an upload, either by finding an existing file to replace or creating a new file record.
   * @param tx
   * @param userId
   * @param folderId
   * @param param3
   * @returns
   */
  private async resolveUploadTarget(
    tx: Prisma.TransactionClient,
    userId: string,
    folderId: string,
    { replaceId, name, contentType }: UploadFileDto,
  ) {
    const where: Prisma.FileWhereInput = { userId, folderId };

    // If a replaceId is provided, we look for an existing file with that ID and an active version of the same content type.
    // Otherwise, we look for a file with the same name (case-insensitive) in the same folder.
    if (replaceId) {
      where.id = replaceId;
      where.versions = { some: { isActive: true, contentType } };
    } else {
      where.name = { equals: name, mode: 'insensitive' };
    }

    const existing = await tx.file.findFirst({
      where,
      select: {
        id: true,
        // Pending uploads also reserve a version number.
        versions: {
          orderBy: { version: 'desc' },
          take: 1,
          select: { version: true },
        },
      },
    });

    // If an existing file is found, we return its ID and the next version number.
    if (existing) {
      const latestVersion = existing.versions[0]?.version ?? 0;
      return { fileId: existing.id, nextVersion: latestVersion + 1 };
    }

    // If a replaceId is provided but no matching file is found, we throw a conflict exception.
    if (replaceId) {
      throw new ConflictException('Select a file and a matching file type.');
    }

    // If no existing file is found, we create a new file record and return its ID with version 1.
    // So that we can create the first version of the file in the same transaction.
    const file = await tx.file.create({
      data: { userId, folderId, name },
      select: { id: true },
    });

    return { fileId: file.id, nextVersion: 1 };
  }
}
