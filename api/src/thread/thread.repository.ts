import type { UpdateThreadDto } from './thread.dto.js';
import { Injectable } from '@nestjs/common';
import { PrismaService } from '../database/prisma.service.js';
import type { Prisma } from '../generated/prisma/client.js';

@Injectable()
export class ThreadRepository {
  constructor(private readonly db: PrismaService) {}

  /**
   * Lists thread summaries with the most recently active threads first.
   * @param userId ID of the folder owner.
   * @param folderId ID of the containing folder.
   * @returns Thread IDs and titles without messages.
   */
  list(userId: string, folderId: string) {
    return this.db.chatThread.findMany({
      where: { userId, folderId },
      select: { id: true, title: true },
      orderBy: [{ updatedAt: 'desc' }, { id: 'asc' }],
    });
  }

  /**
   * Checks whether the thread belongs to the specified user and folder.
   * @param userId ID of the signed-in user.
   * @param folderId ID of the containing folder.
   * @param threadId ID of the requested thread.
   */
  async exists(userId: string, folderId: string, threadId: string) {
    const thread = await this.db.chatThread.findUnique({
      where: { id: threadId, userId, folderId },
      select: { id: true },
    });
    return thread !== null;
  }

  /**
   * Updates the thread activity time before assigning the next message position.
   * @param userId ID of the signed-in user.
   * @param folderId ID of the containing folder.
   * @param threadId ID of the requested thread.
   * @param tx Transaction that also inserts the message.
   */
  async recordActivity(
    userId: string,
    folderId: string,
    threadId: string,
    tx: Prisma.TransactionClient,
  ) {
    const result = await tx.chatThread.updateMany({
      where: { id: threadId, userId, folderId },
      data: { updatedAt: new Date() },
    });
    return result.count === 1;
  }

  /**
   * Stores a thread in the user's folder.
   * @param userId ID of the folder owner.
   * @param folderId ID of the containing folder.
   * @param title Initial thread title.
   */
  create(userId: string, folderId: string, title: string) {
    return this.db.chatThread.create({ data: { userId, folderId, title } });
  }

  /**
   * Updates the title only when the thread, folder and owner all match.
   * @param userId ID of the folder owner.
   * @param folderId ID of the containing folder.
   * @param threadId Unique ID of the thread to rename.
   * @param data Validated thread changes.
   * @returns The updated thread or undefined if no row matched.
   */
  async update(
    userId: string,
    folderId: string,
    threadId: string,
    data: UpdateThreadDto,
  ) {
    const [thread] = await this.db.chatThread.updateManyAndReturn({
      where: { id: threadId, userId, folderId },
      data,
    });
    return thread;
  }

  /**
   * Deletes the matching thread. PostgreSQL cascades to messages and feedback.
   * @param userId ID of the folder owner.
   * @param folderId ID of the containing folder.
   * @param threadId ID of the thread to delete.
   * @returns Whether the thread was deleted.
   */
  async remove(userId: string, folderId: string, threadId: string) {
    const result = await this.db.chatThread.deleteMany({
      where: { id: threadId, userId, folderId },
    });

    return result.count === 1;
  }
}
