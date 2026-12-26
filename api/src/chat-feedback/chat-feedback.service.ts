import { Injectable, NotFoundException } from '@nestjs/common';
import type { UpsertChatFeedbackDto } from './chat-feedback.dto.js';
import { ChatFeedbackRepository } from './chat-feedback.repository.js';

@Injectable()
export class ChatFeedbackService {
  constructor(private readonly repository: ChatFeedbackRepository) {}

  /**
   * Checks reply ownership and replaces the rating, clearing any omitted comment.
   * @param userId ID of the signed-in user.
   * @param folderId ID of the containing folder.
   * @param threadId ID of the containing thread.
   * @param messageId ID of the reply being rated.
   * @param dto Rating and optional comment.
   * @throws NotFoundException if the user's thread has no matching AI reply.
   */
  async createOrUpdate(
    userId: string,
    folderId: string,
    threadId: string,
    messageId: string,
    dto: UpsertChatFeedbackDto,
  ) {
    const reply = await this.repository.findReply(
      userId,
      folderId,
      threadId,
      messageId,
    );
    if (!reply) throw new NotFoundException('Message not found');

    return this.repository.createOrUpdate(reply.id, {
      isPositive: dto.isPositive,
      feedback: dto.feedback || null,
    });
  }
}
