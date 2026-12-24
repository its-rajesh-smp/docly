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

  transaction<T>(work: (tx: Prisma.TransactionClient) => Promise<T>) {
    return this.db.$transaction(work);
  }

  listActiveVersions(userId: string, folderId: string) {
    return this.db.fileVersion.findMany({
      where: { userId, folderId, isActive: true },
      select: versionFields,
      orderBy: { createdAt: 'desc' },
    });
  }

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

  findFile(userId: string, folderId: string, fileId: string) {
    return this.db.file.findUnique({
      where: { id: fileId, userId, folderId },
      select: { id: true },
    });
  }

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

  rename(userId: string, folderId: string, fileId: string, name: string) {
    return this.db.file.update({
      where: { id: fileId, userId, folderId },
      data: { name },
      select: { id: true, folderId: true, name: true },
    });
  }

  findFileWithStorageKeys(userId: string, folderId: string, fileId: string) {
    return this.db.file.findUnique({
      where: { id: fileId, userId, folderId },
      select: { versions: { select: { s3Key: true } } },
    });
  }

  async remove(userId: string, folderId: string, fileId: string) {
    await this.db.file.delete({ where: { id: fileId, userId, folderId } });
  }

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

  createVersion(data: NewVersion, tx: Prisma.TransactionClient = this.db) {
    return tx.fileVersion.create({ data, select: versionFields });
  }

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

  completeVersion(
    userId: string,
    id: string,
    isActive: boolean,
    tx: Prisma.TransactionClient = this.db,
  ) {
    return tx.fileVersion.update({
      where: { id, userId },
      select: versionFields,
      data: { uploadedAt: new Date(), isActive },
    });
  }
}
