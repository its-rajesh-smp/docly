import { Injectable } from '@nestjs/common';
import { PrismaService } from '../database/prisma.service.js';
import type { Prisma } from '../generated/prisma/client.js';
import type { CreateFolderDto, UpdateFolderDto } from './folder.dto.js';

@Injectable()
export class FolderRepository {
  constructor(private readonly db: PrismaService) {}

  create(userId: string, data: CreateFolderDto) {
    return this.db.folder.create({
      data: { name: data.name, description: data.description, userId },
    });
  }

  getAll(userId: string) {
    return this.db.folder.findMany({
      where: { userId },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    });
  }

  get(userId: string, id: string, tx: Prisma.TransactionClient = this.db) {
    return tx.folder.findUniqueOrThrow({ where: { id, userId } });
  }

  async exists(
    userId: string,
    id: string,
    tx: Prisma.TransactionClient = this.db,
  ) {
    const folder = await tx.folder.findUnique({
      where: { id, userId },
      select: { id: true },
    });
    return folder !== null;
  }

  update(userId: string, id: string, data: UpdateFolderDto) {
    return this.db.folder.update({ where: { id, userId }, data });
  }

  async remove(userId: string, id: string) {
    await this.db.folder.delete({ where: { id, userId } });
  }
}
