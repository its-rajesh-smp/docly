import {
  Body,
  Controller,
  Param,
  ParseUUIDPipe,
  Put,
  UseGuards,
} from '@nestjs/common';
import { CurrentUserId, JwtGuard } from '../auth/jwt.guard.js';
import { UpsertChatFeedbackDto } from './chat-feedback.dto.js';
import { ChatFeedbackService } from './chat-feedback.service.js';

@Controller('folders/:folderId/threads/:threadId/messages/:messageId/feedback')
@UseGuards(JwtGuard)
export class ChatFeedbackController {
  constructor(private readonly feedback: ChatFeedbackService) {}

  /**
   * Creates or replaces feedback on an AI reply.
   * @param userId ID of the signed-in user.
   * @param folderId ID of the containing folder.
   * @param threadId ID of the thread containing the reply.
   * @param messageId ID of the reply being rated.
   * @param dto Rating and optional comment.
   */
  @Put()
  createOrUpdate(
    @CurrentUserId() userId: string,
    @Param('folderId', ParseUUIDPipe) folderId: string,
    @Param('threadId', ParseUUIDPipe) threadId: string,
    @Param('messageId', ParseUUIDPipe) messageId: string,
    @Body() dto: UpsertChatFeedbackDto,
  ) {
    return this.feedback.createOrUpdate(
      userId,
      folderId,
      threadId,
      messageId,
      dto,
    );
  }
}
