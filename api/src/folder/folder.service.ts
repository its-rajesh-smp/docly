import { Injectable, NotFoundException } from '@nestjs/common';
import type { Prisma } from '../generated/prisma/client.js';
import { FolderRepository } from './folder.repository.js';
import type { CreateFolderDto, UpdateFolderDto } from './folder.dto.js';

@Injectable()
export class FolderService {
  constructor(private readonly repository: FolderRepository) {}

  /**
   * Creates a folder for the signed-in user.
   * @param userId ID of the signed-in user.
   * @param data Folder name and optional description.
   */
  create(userId: string, data: CreateFolderDto) {
    return this.repository.create(userId, data);
  }

  /**
   * Returns the user's folders in reverse creation order.
   * @param userId ID of the signed-in user.
   */
  getAll(userId: string) {
    return this.repository.getAll(userId);
  }

  /**
   * Returns the user's folder or raises an error if it is missing.
   * @param userId ID of the signed-in user.
   * @param id ID of the requested folder.
   * @param tx Optional transaction shared with the caller.
   */
  get(userId: string, id: string, tx?: Prisma.TransactionClient) {
    return this.repository.get(userId, id, tx);
  }

  /**
   * Checks that the user owns the requested folder.
   * @param userId ID of the signed-in user.
   * @param id ID of the requested folder.
   * @param tx Optional transaction shared with the caller.
   * @throws NotFoundException if the folder is missing or belongs to another user.
   */
  async assertExists(
    userId: string,
    id: string,
    tx?: Prisma.TransactionClient,
  ) {
    if (!(await this.repository.exists(userId, id, tx))) {
      throw new NotFoundException('Folder not found');
    }
  }

  /**
   * Updates the supplied fields of a folder owned by the user.
   * @param userId ID of the signed-in user.
   * @param id ID of the requested folder.
   * @param data Folder fields to change.
   */
  update(userId: string, id: string, data: UpdateFolderDto) {
    return this.repository.update(userId, id, data);
  }

  /**
   * Removes an empty folder owned by the user.
   * @param userId ID of the signed-in user.
   * @param id ID of the requested folder.
   */
  async remove(userId: string, id: string) {
    return this.repository.remove(userId, id);
  }
}
