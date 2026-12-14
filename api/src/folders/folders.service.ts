import { Injectable } from '@nestjs/common';
import { PrismaService } from '../database/prisma.service.js';
import type { CreateFolderDto } from './dto/create-folder.dto.js';
import type { UpdateFolderDto } from './dto/update-folder.dto.js';

@Injectable()
export class FoldersService {
  constructor(private readonly db: PrismaService) {}

  /** Inserts a folder using the database default for an omitted description. */
  create(data: CreateFolderDto) {
    return this.db.folder.create({ data });
  }

  /** Orders by creation time with a stable UUID tie-breaker. */
  list() {
    return this.db.folder.findMany({
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    });
  }

  /** Returns the matching record or raises Prisma P2025 for a missing ID. */
  get(id: string) {
    return this.db.folder.findUniqueOrThrow({ where: { id } });
  }

  /** Updates only supplied fields, preserving omitted values. */
  update(id: string, data: UpdateFolderDto) {
    return this.db.folder.update({ where: { id }, data });
  }

  /** Deletes by primary key in one operation, failing if the row is absent. */
  async remove(id: string) {
    await this.db.folder.delete({ where: { id } });
  }
}
