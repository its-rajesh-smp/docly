import { Injectable, NotFoundException } from '@nestjs/common';
import type { Prisma } from '../generated/prisma/client.js';
import { FolderRepository } from './folder.repository.js';
import type { CreateFolderDto, UpdateFolderDto } from './folder.dto.js';

@Injectable()
export class FolderService {
  constructor(private readonly repository: FolderRepository) {}

  /**
   * Creates a new folder for the specified user with the provided data.
   * @param userId
   * @param data
   * @returns
   */
  create(userId: string, data: CreateFolderDto) {
    return this.repository.create(userId, data);
  }

  /**
   * Get all folders belonging to the specified user, ordered by creation date and ID.
   * @param userId
   * @returns
   */
  getAll(userId: string) {
    return this.repository.getAll(userId);
  }

  /**
   * Get a single folder by its ID and the user's ID, throwing an error if not found.
   * @param userId
   * @param id
   * @returns
   */
  get(userId: string, id: string, tx?: Prisma.TransactionClient) {
    return this.repository.get(userId, id, tx);
  }

  /**
   * Ensures that a folder exists for the specified user and folder ID, throwing a NotFoundException if it does not.
   * @param userId
   * @param id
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
   * Updates a folder's details for the specified user and folder ID with the provided data.
   * @param userId
   * @param id
   * @param data
   * @returns
   */
  update(userId: string, id: string, data: UpdateFolderDto) {
    return this.repository.update(userId, id, data);
  }

  /**
   * Deletes a folder for the specified user and folder ID.
   * @param userId
   * @param id
   */
  async remove(userId: string, id: string) {
    return this.repository.remove(userId, id);
  }
}
