import { Injectable } from '@nestjs/common';
import { PrismaService } from '../database/prisma.service.js';
import type { Prisma } from '../generated/prisma/client.js';

@Injectable()
export class ChatRepository {
  constructor(private readonly db: PrismaService) {}

  /**
   * Commits both messages and the thread activity together.
   * @param work Operations sharing the message transaction.
   */
  transaction<T>(work: (tx: Prisma.TransactionClient) => Promise<T>) {
    return this.db.$transaction(work);
  }

  /**
   * Reads the user's thread from oldest to newest message.
   * @param userId ID of the signed-in user.
   * @param folderId ID of the containing folder.
   * @param threadId ID of the requested thread.
   */
  list(userId: string, folderId: string, threadId: string) {
    return this.db.chatMessage.findMany({
      where: { userId, folderId, threadId },
      orderBy: { orderIndex: 'asc' },
    });
  }

  /**
   * Loads the last 12 messages in chronological order for the agent.
   * @param userId ID of the signed-in user.
   * @param folderId ID of the containing folder.
   * @param threadId ID of the requested thread.
   */
  async recentMessages(userId: string, folderId: string, threadId: string) {
    const messages = await this.db.chatMessage.findMany({
      where: { userId, folderId, threadId },
      orderBy: { orderIndex: 'desc' },
      take: 12,
      select: { role: true, body: true },
    });
    return messages.reverse();
  }

  /**
   * Finds the next message position, starting at one for an empty thread.
   * @param threadId ID of the thread verified by the activity update.
   * @param tx Transaction that updated the thread.
   */
  async nextOrderIndex(threadId: string, tx: Prisma.TransactionClient) {
    const last = await tx.chatMessage.findFirst({
      where: { threadId },
      orderBy: { orderIndex: 'desc' },
      select: { orderIndex: true },
    });
    return (last?.orderIndex ?? 0) + 1;
  }

  /**
   * Inserts a message at its assigned position.
   * @param data Message fields assembled by the chat service.
   * @param tx Transaction shared with the thread activity update.
   */
  create(
    data: Prisma.ChatMessageUncheckedCreateInput,
    tx: Prisma.TransactionClient,
  ) {
    return tx.chatMessage.create({ data });
  }
}
