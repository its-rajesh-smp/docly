import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { v4 as uuidv4 } from 'uuid';
import { DebugService } from '../debug/debug.service.js';
import { DocumentEmbeddingService } from '../document-embedding/document-embedding.service.js';
import { FolderService } from '../folder/folder.service.js';
import type { Prisma } from '../generated/prisma/client.js';
import { RagService } from '../rag/rag.service.js';
import { S3Service } from '../storage/s3.service.js';
import type { UploadFileDto } from './file.dto.js';
import { FileRepository } from './file.repository.js';
import { mapFileVersionToResponse } from './utils/file.util.js';

@Injectable()
export class FileService {
  constructor(
    private readonly repository: FileRepository,
    private readonly s3: S3Service,
    private readonly folder: FolderService,
    private readonly rag: RagService,
    private readonly debug: DebugService,
    private readonly documentEmbedding: DocumentEmbeddingService,
  ) {}

  /**
   * Returns the current file summary when one was generated during ingestion.
   * @param userId ID of the file owner.
   * @param folderId ID of the containing folder.
   * @param fileId ID of the requested file.
   */
  async summary(userId: string, folderId: string, fileId: string) {
    const version = await this.repository.findSummary(userId, folderId, fileId);
    if (!version?.summary) return null;
    return { fileId, name: version.file.name, summary: version.summary };
  }

  /**
   * Reserves a pending version and returns the signed PUT URL and required upload headers.
   * @param userId ID of the signed-in user.
   * @param folderId ID of the containing folder.
   * @param dto File metadata and optional replacement ID.
   * @throws NotFoundException if the user does not own the requested folder.
   * @throws ConflictException if the replacement target is missing or incompatible.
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
   * Checks folder ownership and returns the active version of each file.
   * @param userId ID of the signed-in user.
   * @param folderId ID of the containing folder.
   * @throws NotFoundException if the user does not own the requested folder.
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
   * Generates embeddings before atomically saving vectors, summary and activation state.
   * Repeated calls return the recorded result.
   * @param userId ID of the signed-in user.
   * @param folderId ID of the containing folder.
   * @param fileId ID shared by all versions of the file.
   * @param versionId ID of the specific file version.
   * @throws NotFoundException if the version does not match the user, folder and file.
   * @throws ConflictException if the object is missing or its metadata differs.
   * @throws UnprocessableEntityException if extraction fails.
   * @throws ServiceUnavailableException if storage or embedding generation fails.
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

    // Do not hold a database transaction open during S3 and Gemini requests.
    const { summary, embeddings } = await this.rag.process({
      ...version,
      s3Key,
    });

    return this.repository.transaction(async (tx) => {
      const existing = await this.repository.findCompletedVersion(
        userId,
        fileId,
        versionId,
        tx,
      );

      if (existing) {
        return mapFileVersionToResponse(existing);
      }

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
        summary,
        tx,
      );

      await this.documentEmbedding.storeEmbeddings(
        { id: completed.id, userId, folderId: completed.folderId },
        embeddings,
        tx,
      );

      return mapFileVersionToResponse(completed);
    });
  }

  /**
   * Returns a temporary S3 URL for a completed version.
   * @param userId ID of the signed-in user.
   * @param folderId ID of the containing folder.
   * @param fileId ID shared by all versions of the file.
   * @param versionId ID of the specific file version.
   * @throws NotFoundException if the version does not match the user, folder and file.
   * @throws ConflictException if the upload is still pending.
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
   * Renames the file after checking for a case-insensitive name conflict in its folder.
   * @param userId ID of the signed-in user.
   * @param folderId ID of the containing folder.
   * @param fileId ID shared by all versions of the file.
   * @param name Proposed file name.
   * @throws NotFoundException if the file is missing from the user's folder.
   * @throws ConflictException if another file already uses the name.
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
   * Deletes all versions and their Markdown reports before removing the file record.
   * @param userId ID of the signed-in user.
   * @param folderId ID of the containing folder.
   * @param fileId ID shared by all versions of the file.
   * @throws NotFoundException if the file is missing from the user's folder.
   */
  async remove(userId: string, folderId: string, fileId: string) {
    const file = await this.repository.findFileWithStorageKeys(
      userId,
      folderId,
      fileId,
    );

    if (!file) throw new NotFoundException('File not found');

    for (const { s3Key } of file.versions) {
      await this.debug.removeExtraction(s3Key);
      await this.s3.remove(s3Key);
    }

    await this.repository.remove(userId, folderId, fileId);
  }

  /**
   * Loads the version within the user's folder and file or throws NotFoundException.
   * @param userId ID of the signed-in user.
   * @param folderId ID of the containing folder.
   * @param fileId ID shared by all versions of the file.
   * @param versionId ID of the specific file version.
   * @throws NotFoundException if the version does not match the user, folder and file.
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
   * Resolves a replacement or creates a file and determines the next version number.
   * @param tx Transaction shared with the pending version insert.
   * @param userId ID of the signed-in user.
   * @param folderId ID of the containing folder.
   * @param dto File name, content type and optional replacement ID.
   * @throws ConflictException if the replacement target is missing or incompatible.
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
