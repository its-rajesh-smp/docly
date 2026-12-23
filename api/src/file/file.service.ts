import { storeChunks } from './store-chunks.js';
import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { v4 as uuidv4 } from 'uuid';
import { PrismaService } from '../database/prisma.service.js';
import { FolderService } from '../folder/folder.service.js';
import { RagService } from '../rag/rag.service.js';
import { S3Service } from '../storage/s3.service.js';
import type { UploadFileDto } from './file.dto.js';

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

function present<
  T extends { id: string; fileId: string; file: { name: string } },
>({ id: versionId, fileId, file, ...version }: T) {
  return { ...version, id: fileId, versionId, name: file.name };
}

@Injectable()
export class FileService {
  constructor(
    private readonly db: PrismaService,
    private readonly s3: S3Service,
    private readonly rag: RagService,
    private readonly folder: FolderService,
  ) {}

  /** Reserve a fresh ID only after checking the parent folder. */
  async upload(userId: string, folderId: string, dto: UploadFileDto) {
    await this.folder.assertExists(userId, folderId);
    const id = uuidv4();
    const s3Key = this.s3.key(userId, folderId, id);
    const signed = await this.s3.upload(s3Key, dto);
    const scope = { userId, folderId };
    const file = await this.db.$transaction(async (tx) => {
      const existing = await tx.file.findFirst({
        where: {
          ...scope,
          ...(dto.replaceId
            ? {
                id: dto.replaceId,
                versions: {
                  some: {
                    isActive: true,
                    contentType: dto.contentType,
                  },
                },
              }
            : { name: { equals: dto.name, mode: 'insensitive' } }),
        },
        select: {
          id: true,
          versions: {
            orderBy: { version: 'desc' },
            take: 1,
            select: { version: true },
          },
        },
      });
      if (dto.replaceId && !existing)
        throw new ConflictException('Select a file and a matching file type.');
      const parent =
        existing ??
        (await tx.file.create({ data: { ...scope, name: dto.name } }));
      const version = await tx.fileVersion.create({
        data: {
          id,
          ...scope,
          fileId: parent.id,
          version: (existing?.versions[0]?.version ?? 0) + 1,
          s3Key,
          size: dto.size,
          contentType: dto.contentType,
        },
        select: versionFields,
      });
      return present(version);
    });
    return { file, ...signed };
  }

  async list(userId: string, folderId: string) {
    await this.folder.assertExists(userId, folderId);
    const files = await this.db.file.findMany({
      where: { userId, folderId },
      select: {
        versions: {
          select: versionFields,
          // Prefer the active version while a replacement is still pending.
          orderBy: [{ isActive: 'desc' }, { version: 'desc' }],
        },
      },
      orderBy: { createdAt: 'desc' },
    });
    return files.flatMap(({ versions }) => {
      const [current, ...history] = versions;
      if (!current) return [];
      return [{ ...present(current), versions: history.map(present) }];
    });
  }

  async complete(userId: string, id: string) {
    const { s3Key, ...version } = await this.findVersionOrThrow(userId, id);
    if (version.uploadedAt) return present(version);
    await this.s3.confirm(s3Key, version);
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
        const completed = await tx.fileVersion.update({
          where: { id, userId },
          select: versionFields,
          data: {
            uploadedAt: new Date(),
            isActive,
            summary,
          },
        });

        await storeChunks(tx, { id, userId, folderId }, { rows, tables });
        return present(completed);
      },
      { timeout: 120000 },
    );
  }

  async download(userId: string, id: string) {
    const version = await this.findVersionOrThrow(userId, id);
    if (!version.uploadedAt) throw new ConflictException('Upload is pending');
    return this.s3.download(version.s3Key, version.file.name);
  }

  async rename(userId: string, fileId: string, name: string) {
    const file = await this.db.file.findUnique({
      where: { id: fileId, userId },
      select: { folderId: true },
    });
    if (!file) throw new NotFoundException('File not found');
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
      throw new ConflictException('A document with that name already exists');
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

  private async findVersionOrThrow(userId: string, id: string) {
    const version = await this.db.fileVersion.findUnique({
      where: { id, userId },
      select: { ...versionFields, s3Key: true },
    });
    if (!version) throw new NotFoundException('File not found');
    return version;
  }
}
