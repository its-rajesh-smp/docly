import { Injectable } from '@nestjs/common';
import { PrismaService } from '../database/prisma.service.js';
import type { CreateFolderDto } from './dto/create-folder.dto.js';
import type { UpdateFolderDto } from './dto/update-folder.dto.js';

@Injectable()
export class FoldersService {
  constructor(private readonly db: PrismaService) {}

  /** Inserts a folder using the database default for an omitted description. */
  create(userId: string, data: CreateFolderDto) {
    return this.db.folder.create({
      data: { name: data.name, description: data.description, userId },
    });
  }

  /** Orders by creation time with a stable UUID tie-breaker. */
  list(userId: string) {
    return this.db.folder.findMany({
      where: { userId },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    });
  }

  /** Returns the matching record or raises Prisma P2025 for a missing ID. */
  get(userId: string, id: string) {
    return this.db.folder.findUniqueOrThrow({ where: { id, userId } });
  }

  /** Updates only supplied fields, preserving omitted values. */
  update(userId: string, id: string, data: UpdateFolderDto) {
    return this.db.folder.update({ where: { id, userId }, data });
  }

  /** Deletes by primary key in one operation, failing if the row is absent. */
  async remove(userId: string, id: string) {
    await this.db.folder.delete({ where: { id, userId } });
  }
}
