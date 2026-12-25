import {
  Body,
  Controller,
  Get,
  HttpCode,
  type MessageEvent,
  Param,
  ParseUUIDPipe,
  RequestMethod,
  Sse,
  UseGuards,
} from '@nestjs/common';
import { Observable } from 'rxjs';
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
   * Streams progress and confirms the reply after both messages commit.
   * @param userId ID of the signed-in user.
   * @param folderId ID of the containing folder.
   * @param threadId ID of the receiving thread.
   * @param dto Validated question.
   * @returns Chat events until the reply finishes or the client disconnects.
   */
  @Sse('chat', { method: RequestMethod.POST })
  @HttpCode(200)
  create(
    @CurrentUserId() userId: string,
    @Param('folderId', ParseUUIDPipe) folderId: string,
    @Param('threadId', ParseUUIDPipe) threadId: string,
    @Body() dto: CreateMessageDto,
  ): Observable<MessageEvent> {
    return new Observable((subscriber) => {
      const controller = new AbortController();

      const reply = this.chat.create(userId, folderId, threadId, dto.question, {
        signal: controller.signal,
        emit: (type, data) => subscriber.next({ type, data }),
      });

      void reply.then(
        (data) => {
          subscriber.next({ type: 'done', data });
          subscriber.complete();
        },
        (error: unknown) => subscriber.error(error),
      );

      // Nest unsubscribes when the client closes the SSE connection.
      return () => controller.abort();
    });
  }
}
