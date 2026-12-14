import {
  Body,
  Controller,
  Param,
  ParseUUIDPipe,
  Post,
  Res,
  UseGuards,
} from '@nestjs/common';
import type { Response } from 'express';
import { CurrentUserId, JwtGuard } from '../auth/jwt.guard.js';
import { ChatDto } from './chat.dto.js';
import { ChatService } from './chat.service.js';

@Controller('folders/:folderId/chat')
@UseGuards(JwtGuard)
export class ChatController {
  constructor(private chat: ChatService) {}

  /** Stream JSON messages over POST SSE with bearer authentication. */
  @Post()
  async ask(
    @CurrentUserId() userId: string,
    @Param('folderId', ParseUUIDPipe) folderId: string,
    @Body() dto: ChatDto,
    @Res() response: Response,
  ) {
    await this.chat.check(userId, folderId);
    response
      .status(200)
      .set({
        'Content-Type': 'text/event-stream; charset=utf-8',
        'Cache-Control': 'no-cache, no-transform',
        'X-Accel-Buffering': 'no',
      });
    response.flushHeaders();
    const abort = new AbortController();
    response.on('close', () => abort.abort());
    const send = (data: object) =>
      response.write('data: ' + JSON.stringify(data) + '\n\n');
    try {
      for await (const event of this.chat.ask(
        userId,
        folderId,
        dto.question,
        abort.signal,
      )) {
        if (abort.signal.aborted) break;
        send(event);
      }
    } catch {
      if (!abort.signal.aborted)
        send({ error: 'Could not generate an answer. Please try again.' });
    } finally {
      response.end();
    }
  }
}
