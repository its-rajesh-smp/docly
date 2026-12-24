import type { UpdateThreadDto } from './thread.dto.js';
import { Injectable } from '@nestjs/common';
import { PrismaService } from '../database/prisma.service.js';

@Injectable()
export class ThreadRepository {
  constructor(private readonly db: PrismaService) {}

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
}
