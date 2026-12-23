import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../database/prisma.service.js';
import type { CreateFolderDto, UpdateFolderDto } from './folder.dto.js';
import { Prisma } from '../generated/prisma/browser.js';

@Injectable()
export class FolderService {
  constructor(private readonly db: PrismaService) {}

  /**
   * Creates a new folder for the specified user with the provided data.
   * @param userId
   * @param data
   * @returns
   */
  create(userId: string, data: CreateFolderDto) {
    return this.db.folder.create({
      data: { name: data.name, description: data.description, userId },
    });
  }

  /**
   * Get all folders belonging to the specified user, ordered by creation date and ID.
   * @param userId
   * @returns
   */
  getAll(userId: string) {
    return this.db.folder.findMany({
      where: { userId },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    });
  }

  /**
   * Get a single folder by its ID and the user's ID, throwing an error if not found.
   * @param userId
   * @param id
   * @returns
   */
  get(userId: string, id: string) {
    return this.db.folder.findUniqueOrThrow({ where: { id, userId } });
  }

  /**
   * Ensures that a folder exists for the specified user and folder ID, throwing a NotFoundException if it does not.
   * @param userId
   * @param id
   */
  async assertExists(userId: string, id: string) {
    const folder = await this.db.folder.findUnique({
      where: { id, userId },
      select: { id: true },
    });
    if (!folder) throw new NotFoundException('Folder not found');
  }

  /**
   * Locks a folder for the specified user and folder ID.
   * @param tx
   * @param userId
   * @param id
   */
  async lock(tx: Prisma.TransactionClient, userId: string, id: string) {
    await tx.folder.update({
      where: { id, userId },
      data: { fileRevision: { increment: 1 } },
    });
  }

  /**
   * Updates a folder's details for the specified user and folder ID with the provided data.
   * @param userId
   * @param id
   * @param data
   * @returns
   */
  update(userId: string, id: string, data: UpdateFolderDto) {
    return this.db.folder.update({ where: { id, userId }, data });
  }

  /**
   * Deletes a folder for the specified user and folder ID.
   * @param userId
   * @param id
   */
  async remove(userId: string, id: string) {
    await this.db.folder.delete({ where: { id, userId } });
  }
}
