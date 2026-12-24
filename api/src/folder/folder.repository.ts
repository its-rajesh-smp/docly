import { Injectable } from '@nestjs/common';
import { PrismaService } from '../database/prisma.service.js';
import type { Prisma } from '../generated/prisma/client.js';
import type { CreateFolderDto, UpdateFolderDto } from './folder.dto.js';

@Injectable()
export class FolderRepository {
  constructor(private readonly db: PrismaService) {}

  /**
   * Creates a folder owned by the given user.
   * @param userId ID of the signed-in user.
   * @param data Folder name and optional description.
   */
  create(userId: string, data: CreateFolderDto) {
    return this.db.folder.create({
      data: { name: data.name, description: data.description, userId },
    });
  }

  /**
   * Lists the user's folders newest first, breaking ties by descending ID.
   * @param userId ID of the signed-in user.
   */
  getAll(userId: string) {
    return this.db.folder.findMany({
      where: { userId },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    });
  }

  /**
   * Loads a folder by owner and ID, throwing if no record matches.
   * @param userId ID of the signed-in user.
   * @param id ID of the requested folder.
   * @param tx Optional transaction shared with the caller.
   */
  get(userId: string, id: string, tx: Prisma.TransactionClient = this.db) {
    return tx.folder.findUniqueOrThrow({ where: { id, userId } });
  }

  /**
   * Checks ownership and existence by selecting only the folder ID.
   * @param userId ID of the signed-in user.
   * @param id ID of the requested folder.
   * @param tx Optional transaction shared with the caller.
   */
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

  /**
   * Applies the supplied changes to a folder owned by the user.
   * @param userId ID of the signed-in user.
   * @param id ID of the requested folder.
   * @param data Folder fields to change.
   */
  update(userId: string, id: string, data: UpdateFolderDto) {
    return this.db.folder.update({ where: { id, userId }, data });
  }

  /**
   * Deletes the user's folder. The database rejects deletion while files remain.
   * @param userId ID of the signed-in user.
   * @param id ID of the requested folder.
   */
  async remove(userId: string, id: string) {
    await this.db.folder.delete({ where: { id, userId } });
  }
}
