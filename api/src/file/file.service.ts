import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { v4 as uuidv4 } from 'uuid';
import type { Prisma } from '../generated/prisma/client.js';
import { FileRepository, type FileVersionWithFile } from './file.repository.js';
import { FolderService } from '../folder/folder.service.js';
import { S3Service } from '../storage/s3.service.js';
import type { UploadFileDto } from './file.dto.js';

// Keep the logical file ID stable across uploads. Only storage actions need a version ID.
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
    private readonly repository: FileRepository,
    private readonly s3: S3Service,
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

    const version = await this.repository.transaction(async (tx) => {
      // Resolve the target file for the upload, either by finding an existing file to replace or creating a new file record.
      const { fileId, nextVersion } = await this.resolveUploadTarget(
        tx,
        userId,
        folderId,
        dto,
      );

      // Create a new file version record in the database, linking it to the resolved file ID and the generated S3 key.
      return this.repository.createVersion(
        {
          id: versionId,
          userId,
          folderId,
          fileId,
          version: nextVersion,
          s3Key,
          size: dto.size,
          contentType: dto.contentType,
        },
        tx,
      );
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

    const activeVersions = await this.repository.listActiveVersions(
      userId,
      folderId,
    );

    return activeVersions.map(mapFileVersionToResponse);
  }

  /**
   * Complete the upload process for a file version, confirming the upload with S3.
   */
  async complete(
    userId: string,
    folderId: string,
    fileId: string,
    versionId: string,
  ) {
    const { s3Key, ...version } = await this.findVersionOrThrow(
      userId,
      folderId,
      fileId,
      versionId,
    );

    // If the file version has already been marked as uploaded, we can return it directly without reprocessing.
    if (version.uploadedAt) {
      return mapFileVersionToResponse(version);
    }

    await this.s3.confirm(s3Key, version);

    return this.repository.transaction(async (tx) => {
      const previous = await this.repository.findActiveVersion(
        userId,
        version.fileId,
        tx,
      );

      // Keep the newest completed version active.
      const isActive = !previous || previous.version < version.version;
      if (isActive && previous) {
        await this.repository.deactivateVersion(userId, previous.id, tx);
      }

      const completed = await this.repository.completeVersion(
        userId,
        versionId,
        isActive,
        tx,
      );
      return mapFileVersionToResponse(completed);
    });
  }

  /**
   * Create a download URL for a completed file version.
   */
  async download(
    userId: string,
    folderId: string,
    fileId: string,
    versionId: string,
  ) {
    const version = await this.findVersionOrThrow(
      userId,
      folderId,
      fileId,
      versionId,
    );

    if (!version.uploadedAt) {
      throw new ConflictException('Upload is pending');
    }

    return this.s3.download(version.s3Key, version.file.name);
  }

  /**
   * Rename a file for the specified user and file ID, ensuring no name conflicts within the same folder.
   */
  async rename(userId: string, folderId: string, fileId: string, name: string) {
    const file = await this.repository.findFile(userId, folderId, fileId);

    if (!file) throw new NotFoundException('File not found');

    // [NOTE]: We should implement a slug based naming system to avoid conflicts and ensure unique names within a folder.
    // For now, we check for conflicts manually.
    const conflict = await this.repository.findNameConflict(
      userId,
      folderId,
      fileId,
      name,
    );

    if (conflict)
      throw new ConflictException('A document with that name already exists.');

    return this.repository.rename(userId, folderId, fileId, name);
  }

  /**
   * Remove a file and all its versions.
   */
  async remove(userId: string, folderId: string, fileId: string) {
    const file = await this.repository.findFileWithStorageKeys(
      userId,
      folderId,
      fileId,
    );

    if (!file) throw new NotFoundException('File not found');

    for (const { s3Key } of file.versions) {
      await this.s3.remove(s3Key);
    }

    await this.repository.remove(userId, folderId, fileId);
  }

  /**
   * Find a file version by user ID and version ID, throwing a NotFoundException if it does not exist.
   */
  private async findVersionOrThrow(
    userId: string,
    folderId: string,
    fileId: string,
    versionId: string,
  ) {
    const version = await this.repository.findVersion(
      userId,
      folderId,
      fileId,
      versionId,
    );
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
    // If a replaceId is provided, we look for an existing file with that ID and an active version of the same content type.
    // Otherwise, we look for a file with the same name (case-insensitive) in the same folder.
    const existing = replaceId
      ? await this.repository.findReplacement(
          userId,
          folderId,
          replaceId,
          contentType,
          tx,
        )
      : await this.repository.findByName(userId, folderId, name, tx);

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
    const file = await this.repository.createFile(userId, folderId, name, tx);

    return { fileId: file.id, nextVersion: 1 };
  }
}
