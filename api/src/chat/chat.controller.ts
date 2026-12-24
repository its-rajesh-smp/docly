import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  UseGuards,
} from '@nestjs/common';
import { CurrentUserId, JwtGuard } from '../auth/jwt.guard.js';
import { CreateMessageDto } from './chat.dto.js';
import { ChatService } from './chat.service.js';

@Controller('folders/:folderId/threads/:threadId')
@UseGuards(JwtGuard)
export class ChatController {
  constructor(private readonly chat: ChatService) {}

  /**
   * Lists the messages in an existing thread.
   * @param userId ID of the signed-in user.
   * @param folderId ID of the containing folder.
   * @param threadId ID of the requested thread.
   */
  @Get('list')
  list(
    @CurrentUserId() userId: string,
    @Param('folderId', ParseUUIDPipe) folderId: string,
    @Param('threadId', ParseUUIDPipe) threadId: string,
  ) {
    return this.chat.list(userId, folderId, threadId);
  }

  /**
   * Returns the saved question and the agent's reply.
   * @param userId ID of the signed-in user.
   * @param folderId ID of the containing folder.
   * @param threadId ID of the receiving thread.
   * @param dto Validated question.
   */
  @Post('chat')
  create(
    @CurrentUserId() userId: string,
    @Param('folderId', ParseUUIDPipe) folderId: string,
    @Param('threadId', ParseUUIDPipe) threadId: string,
    @Body() dto: CreateMessageDto,
  ) {
    return this.chat.create(userId, folderId, threadId, dto.question);
  }
}
