import {
  Body,
  Res,
  Controller,
  Header,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
  UseGuards,
} from '@nestjs/common';
import type { Response } from 'express';
import { CurrentUserId, JwtGuard } from '../auth/jwt.guard.js';
import { ChatService } from './chat.service.js';
import { RetrieverService } from '../rag/retrieval/retriever.service.js';
import { QuestionDto, ChatDto, FeedbackDto } from './chat.dto.js';

@Controller('folders/:folderId')
@UseGuards(JwtGuard)
export class ChatController {
  constructor(
    private readonly retriever: RetrieverService,
    private readonly chats: ChatService,
  ) {}

  /** Returns a single JSON answer without saving a thread. */
  @Post('ask')
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  async ask(
    @CurrentUserId() userId: string,
    @Param('folderId', ParseUUIDPipe) folderId: string,
    @Body() body: QuestionDto,
  ) {
    const {answer} = await this.retriever.ask(userId, folderId, body.question);
    return {answer};
  }

  /** Rates the reply identified by messageId in the request body. */
  @Post('chat/feedback')
  @HttpCode(204)
  feedback(
    @CurrentUserId() userId: string,
    @Param('folderId', ParseUUIDPipe) folderId: string,
    @Body() body: FeedbackDto,
  ) {
    return this.chats.feedback(userId, folderId, body);
  }

  /** Streams server-sent events and saves the conversation in a thread. */
  @Post('chat')
  async chat(
    @CurrentUserId() userId: string,
    @Param('folderId', ParseUUIDPipe) folderId: string,
    @Body() body: ChatDto,
    @Res() res: Response,
  ) {
    const abort = new AbortController();
    res.on('close', () => abort.abort());
    const send = (event: string, data: unknown) => {
      if (res.destroyed) return;
      if (!res.headersSent)
        res.status(200).set({
          'Content-Type': 'text/event-stream; charset=utf-8',
          'Cache-Control': 'no-cache, no-store, no-transform',
          'X-Accel-Buffering': 'no',
        });
      res.write('event: ' + event + '\ndata: ' + JSON.stringify(data) + '\n\n');
    };
    const keepAlive = setInterval(() => {
      if (res.headersSent && !res.destroyed) res.write(': ping\n\n');
    }, 15000);
    try {
      const result = await this.chats.chat(userId, folderId, body, {
        emit: send,
        signal: abort.signal,
      });
      send('done', result);
    } catch (error) {
      if (!res.headersSent) throw error;
      send('error', 'Could not complete the answer. Please try again.');
    } finally {
      clearInterval(keepAlive);
      if (res.headersSent) res.end();
    }
  }
}
