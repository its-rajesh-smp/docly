import { Injectable } from '@nestjs/common';
import { PrismaService } from '../database/prisma.service.js';
import type { UpsertChatFeedbackDto } from './chat-feedback.dto.js';

@Injectable()
export class ChatFeedbackRepository {
  constructor(private readonly db: PrismaService) {}

  /**
   * Finds an AI reply only within the specified user's folder and thread.
   * @param userId ID of the thread owner.
   * @param folderId ID of the containing folder.
   * @param threadId ID of the containing thread.
   * @param messageId ID of the requested reply.
   */
  findReply(
    userId: string,
    folderId: string,
    threadId: string,
    messageId: string,
  ) {
    return this.db.chatMessage.findUnique({
      where: { id: messageId, userId, folderId, threadId, role: 'AI' },
      select: { id: true },
    });
  }

  /**
   * Uses the unique message ID to create or replace a single feedback record.
   * @param messageId ID of the verified reply.
   * @param data Rating and comment to persist.
   */
  createOrUpdate(messageId: string, data: UpsertChatFeedbackDto) {
    return this.db.chatFeedback.upsert({
      where: { messageId },
      create: {
        messageId,
        isPositive: data.isPositive,
        feedback: data.feedback,
      },
      update: data,
    });
  }
}
