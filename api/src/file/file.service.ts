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

type FileState = { active: boolean; uploadedAt: Date | null };

/**
 * Asserts that the file has not changed since it was last read, throwing a ConflictException if it has.
 * @param before state of the file before the operation
 * @param current state of the file, or null if it has been deleted
 */
function assertFileUnchanged(
  before: FileState,
  current: FileState | null,
): asserts current is FileState {
  const changed =
    !current ||
    current.active !== before.active ||
    Boolean(current.uploadedAt) !== Boolean(before.uploadedAt);

  if (changed) {
    throw new ConflictException('File changed. Refresh before deleting.');
  }
}

/**
 * Throws if the file is an old version and cannot be deleted directly.
 * @param file state of the file to check
 */
function assertNotOldVersion(file: FileState) {
  const isOldVersion = file.uploadedAt && !file.active;

  if (isOldVersion) {
    throw new ConflictException(
      'Delete the current document to remove its versions.',
    );
  }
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
    const signed = await this.s3.upload(this.s3.key(userId, folderId, id), dto);

    const file = await this.db.$transaction(async (tx) => {
      await this.folder.lock(tx, userId, folderId);

      const target = dto.replaceId
        ? await tx.file.findFirst({
            where: {
              folderId,
              id: dto.replaceId,
              active: true,
              contentType: dto.contentType,
            },
          })
        : null;

      if (dto.replaceId && !target)
        throw new ConflictException(
          'Select the current version and a matching file type.',
        );

      const last = await tx.file.findFirst({
        where: target
          ? { folderId, documentId: target.documentId }
          : { folderId, name: { equals: dto.name, mode: 'insensitive' } },
        orderBy: { version: 'desc' },
      });

      return tx.file.create({
        data: {
          id,
          folderId,
          name: last?.name ?? dto.name,
          size: dto.size,
          contentType: dto.contentType,
          documentId: last?.documentId ?? id,
          version: (last?.version ?? 0) + 1,
        },
      });
    });

    return { file, ...signed };
  }

  /** List ready and pending files so incomplete uploads can be removed. */
  async list(userId: string, folderId: string) {
    await this.folder.assertExists(userId, folderId);
    const rows = await this.db.file.findMany({
      where: { folderId, folder: { userId } },
      orderBy: { version: 'desc' },
    });
    const archived = new Map<string, typeof rows>();
    for (const file of rows) {
      if (file.active || !file.uploadedAt) continue;
      const versions = archived.get(file.documentId) ?? [];
      versions.push(file);
      archived.set(file.documentId, versions);
    }
    return rows
      .filter((file) => file.active || !file.uploadedAt)
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
      .map((file) => ({
        ...file,
        versions: file.active ? (archived.get(file.documentId) ?? []) : [],
      }));
  }

  /** Confirm uploads idempotently after S3 accepts the PUT. */
  async complete(userId: string, id: string) {
    const file = await this.findOrThrow(userId, id);
    if (file.uploadedAt) return file;
    const key = this.s3.key(userId, file.folderId, id);
    await this.s3.confirm(key, file);
    const { rows, summary, tables } = await this.rag.process(
      key,
      file.contentType,
    );
    return this.db.$transaction(async (tx) => {
      await this.folder.lock(tx, userId, file.folderId);
      const fresh = await tx.file.findUniqueOrThrow({ where: { id } });
      if (fresh.uploadedAt) return fresh;
      const previous = await tx.file.findFirst({
        where: { documentId: file.documentId, active: true },
      });
      const activate = !previous || previous.version < file.version;
      if (activate && previous) {
        await tx.file.update({
          where: { id: previous.id },
          data: { active: false },
        });
        await tx.chatTurn.updateMany({
          where: {
            thread: { folderId: file.folderId },
            sourceIds: { has: previous.id },
          },
          data: { outdated: true },
        });
      }
      const completed = await tx.file.update({
        where: { id, folder: { userId } },
        data: { uploadedAt: new Date(), active: activate },
      });
      await tx.$executeRaw`DELETE FROM document_embeddings WHERE "fileId" = ${id}::uuid`;
      for (let i = 0; i < rows.length; i += 100) {
        const batch = JSON.stringify(rows.slice(i, i + 100));
        await tx.$executeRaw`INSERT INTO document_embeddings ("fileId",position,kind,content,metadata,embedding)
        SELECT ${id}::uuid,position,kind,content,metadata,embedding::vector
        FROM jsonb_to_recordset(${batch}::jsonb)
        AS r(position integer,kind text,content text,metadata jsonb,embedding text)`;
      }
      for (const { position, data } of tables) {
        for (let start = 0; start < data.length; start += 500) {
          await tx.documentTableRow.createMany({
            data: data.slice(start, start + 500).map((row, index) => ({
              fileId: id,
              position,
              rowNumber: start + index + 1,
              data: row,
            })),
          });
        }
      }
      if (summary) {
        await tx.documentSummary.upsert({
          where: { fileId: id },
          create: { fileId: id, ...summary },
          update: summary,
        });
      } else {
        await tx.documentSummary.deleteMany({ where: { fileId: id } });
      }
      return completed;
    });
  }

  /** Issue a short-lived URL only for confirmed files. */
  async download(userId: string, id: string) {
    const file = await this.findOrThrow(userId, id);
    if (!file.uploadedAt) throw new ConflictException('Upload is pending');
    return this.s3.download(this.s3.key(userId, file.folderId, id), file.name);
  }

  /** Rename metadata without changing the storage key. */
  async rename(userId: string, id: string, name: string) {
    const file = await this.findOrThrow(userId, id);

    return this.db.$transaction(async (tx) => {
      await this.folder.lock(tx, userId, file.folderId);
      const conflict = await tx.file.findFirst({
        where: {
          folderId: file.folderId,
          documentId: { not: file.documentId },
          name: { equals: name, mode: 'insensitive' },
        },
      });

      if (conflict)
        throw new ConflictException('A document with that name already exists');

      await tx.file.updateMany({
        where: { documentId: file.documentId },
        data: { name },
      });

      return tx.file.findUniqueOrThrow({ where: { id } });
    });
  }

  /**
   * Remove a file and all its versions, along with any associated embeddings, tables, and chat turns.
   * @param userId
   * @param id
   */
  async remove(userId: string, id: string) {
    const file = await this.findOrThrow(userId, id);
    const folderId = file.folderId;

    await this.db.$transaction(
      async (tx) => {
        await this.folder.lock(tx, userId, folderId);

        const current = await tx.file.findUnique({ where: { id } });

        // Stop if the file was deleted or changed while we waited for the folder lock.
        assertFileUnchanged(file, current);

        // Stop if it's an old version, which can only be deleted with the current document.
        assertNotOldVersion(current);

        const versions = current.active
          ? await tx.file.findMany({
              where: { folderId, documentId: file.documentId },
              select: { id: true },
            })
          : [current];

        const ids = versions.map((version) => version.id);

        const affected = { sourceIds: { hasSome: ids } };

        await tx.chatThread.updateMany({
          where: { folderId, turns: { some: affected } },
          data: { revision: { increment: 1 } },
        });

        await tx.chatTurn.deleteMany({
          where: { thread: { folderId }, ...affected },
        });

        for (const version of versions) {
          const key = this.s3.key(userId, folderId, version.id);
          await this.rag.remove(key);
          await this.s3.remove(key);
        }

        await tx.file.deleteMany({ where: { folderId, id: { in: ids } } });
      },
      { timeout: 120000 },
    );
  }

  /**
   * Check that the file exists and belongs to the user, returning the record for further operations.
   * @param userId
   * @param id
   * @returns
   */
  private async findOrThrow(userId: string, id: string) {
    const file = await this.db.file.findUnique({
      where: { id, folder: { userId } },
    });
    if (!file) throw new NotFoundException('File not found');
    return file;
  }
}
