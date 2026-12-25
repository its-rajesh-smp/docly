import type { UpdateThreadDto } from './thread.dto.js';
import { Injectable, NotFoundException } from '@nestjs/common';
import { FolderService } from '../folder/folder.service.js';
import { ThreadRepository } from './thread.repository.js';
import type { Prisma } from '../generated/prisma/client.js';

@Injectable()
export class ThreadService {
  constructor(
    private readonly repository: ThreadRepository,
    private readonly folder: FolderService,
  ) {}

  /**
   * Lists threads after checking folder ownership.
   * @param userId ID of the signed-in user.
   * @param folderId ID of the containing folder.
   * @throws NotFoundException if the folder is missing or inaccessible.
   */
  async list(userId: string, folderId: string) {
    await this.folder.assertExists(userId, folderId);

    return this.repository.list(userId, folderId);
  }

  /**
   * Checks ownership before reading a thread's messages.
   * @param userId ID of the signed-in user.
   * @param folderId ID of the containing folder.
   * @param threadId ID of the requested thread.
   * @throws NotFoundException if the thread is missing or inaccessible.
   */
  async assertExists(userId: string, folderId: string, threadId: string) {
    if (!(await this.repository.exists(userId, folderId, threadId))) {
      throw new NotFoundException('Thread not found');
    }
  }

  /**
   * Records new activity only for a thread in the user's folder.
   * @param userId ID of the signed-in user.
   * @param folderId ID of the containing folder.
   * @param threadId ID of the requested thread.
   * @param tx Transaction shared with the new message.
   * @throws NotFoundException if the thread is missing or inaccessible.
   */
  async recordActivity(
    userId: string,
    folderId: string,
    threadId: string,
    tx: Prisma.TransactionClient,
  ) {
    if (
      !(await this.repository.recordActivity(userId, folderId, threadId, tx))
    ) {
      throw new NotFoundException('Thread not found');
    }
  }

  /**
   * Creates a thread titled "New Thread" after checking folder ownership.
   * @param userId ID of the signed-in user.
   * @param folderId ID of the containing folder.
   * @throws NotFoundException if the folder is missing or belongs to another user.
   */
  async create(userId: string, folderId: string) {
    await this.folder.assertExists(userId, folderId);
    return this.repository.create(userId, folderId, 'New Thread');
  }

  /**
   * Renames a thread owned by the user in the requested folder.
   * @param userId ID of the signed-in user.
   * @param folderId ID of the containing folder.
   * @param threadId ID of the thread to rename.
   * @param data Validated thread changes.
   * @throws NotFoundException if no thread matches the owner, folder and ID.
   */
  async update(
    userId: string,
    folderId: string,
    threadId: string,
    data: UpdateThreadDto,
  ) {
    const thread = await this.repository.update(
      userId,
      folderId,
      threadId,
      data,
    );
    if (!thread) throw new NotFoundException('Thread not found');
    return thread;
  }

  /**
   * Removes a thread owned by the user in the requested folder.
   * @param userId ID of the signed-in user.
   * @param folderId ID of the containing folder.
   * @param threadId ID of the thread to delete.
   * @throws NotFoundException if the thread is missing or inaccessible.
   */
  async remove(userId: string, folderId: string, threadId: string) {
    const removed = await this.repository.remove(userId, folderId, threadId);

    if (!removed) {
      throw new NotFoundException('Thread not found');
    }
  }
}
