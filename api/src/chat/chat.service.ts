import { Injectable } from '@nestjs/common';
import { ThreadService } from '../thread/thread.service.js';
import { ChatRepository } from './chat.repository.js';

@Injectable()
export class ChatService {
  constructor(
    private readonly repository: ChatRepository,
    private readonly threads: ThreadService,
  ) {}

  /**
   * Returns messages in conversation order, including an empty list for a new thread.
   * @param userId ID of the signed-in user.
   * @param folderId ID of the containing folder.
   * @param threadId ID of the requested thread.
   * @throws NotFoundException if the thread is missing or inaccessible.
   */
  async list(userId: string, folderId: string, threadId: string) {
    await this.threads.assertExists(userId, folderId, threadId);
    return this.repository.list(userId, folderId, threadId);
  }

  /**
   * Appends a human question and updates thread activity in one transaction.
   * @param userId ID of the signed-in user.
   * @param folderId ID of the containing folder.
   * @param threadId ID of the receiving thread.
   * @param question Trimmed question text.
   * @throws NotFoundException if the thread is missing or inaccessible.
   */
  create(userId: string, folderId: string, threadId: string, question: string) {
    return this.repository.transaction(async (tx) => {
      // Update the thread's activity timestamp before creating the new message.
      await this.threads.recordActivity(userId, folderId, threadId, tx);

      // Determine the next order index for the new message in this thread.
      const orderIndex = await this.repository.nextOrderIndex(threadId, tx);

      return this.repository.create(
        {
          userId,
          folderId,
          threadId,
          orderIndex,
          role: 'HUMAN',
          body: question,
        },
        tx,
      );
    });
  }
}
