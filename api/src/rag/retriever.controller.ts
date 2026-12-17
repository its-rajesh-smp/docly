import {
  Body,
  Get,
  Patch,
  Delete,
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
import { z } from 'zod';
import { CurrentUserId, JwtGuard } from '../auth/jwt.guard.js';
import { ThreadService } from './thread.service.js';
import { RetrieverService } from './retriever.service.js';

class QuestionDto {
  static readonly schema = z.strictObject({
    question: z.string().trim().min(1).max(2000),
  });
  declare question: string;
}

class ChatDto {
  static readonly schema = QuestionDto.schema
    .extend({
      threadId: z.uuid().optional(),
      regenerateId: z.uuid().optional(),
      editId: z.uuid().optional(),
      revision: z.number().int().nonnegative().optional(),
    })
    .refine((b) =>
      b.threadId
        ? b.revision !== undefined && !(b.editId && b.regenerateId)
        : !b.editId && !b.regenerateId && b.revision === undefined,
    );
  declare question: string;
  declare threadId?: string;
  declare regenerateId?: string;
  declare editId?: string;
  declare revision?: number;
}
class NameDto {
  static readonly schema = z.strictObject({
    name: z.string().trim().min(1).max(150),
  });
  declare name: string;
}
class FeedbackDto {
  static readonly schema = z.strictObject({
    turnId: z.uuid(),
    positive: z.boolean(),
    details: z.string().trim().max(2000).default(''),
  });
  declare turnId: string;
  declare positive: boolean;
  declare details: string;
}
@Controller('folders/:folderId')
@UseGuards(JwtGuard)
export class RetrieverController {
  constructor(
    private readonly retriever: RetrieverService,
    private readonly threads: ThreadService,
  ) {}
  @Get('threads')
  @Header('Cache-Control', 'no-store')
  list(
    @CurrentUserId() user: string,
    @Param('folderId', ParseUUIDPipe) folder: string,
  ) {
    return this.threads.list(user, folder);
  }
  @Post('threads')
  create(
    @CurrentUserId() user: string,
    @Param('folderId', ParseUUIDPipe) folder: string,
    @Body() body: NameDto,
  ) {
    return this.threads.create(user, folder, body.name);
  }
  @Get('threads/:id')
  @Header('Cache-Control', 'no-store')
  read(
    @CurrentUserId() user: string,
    @Param('folderId', ParseUUIDPipe) folder: string,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.threads.read(user, folder, id);
  }
  @Patch('threads/:id')
  @HttpCode(204)
  rename(
    @CurrentUserId() user: string,
    @Param('folderId', ParseUUIDPipe) folder: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: NameDto,
  ) {
    return this.threads.rename(user, folder, id, body.name);
  }
  @Delete('threads/:id')
  @HttpCode(204)
  remove(
    @CurrentUserId() user: string,
    @Param('folderId', ParseUUIDPipe) folder: string,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.threads.remove(user, folder, id);
  }

  @Post('ask')
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  ask(
    @CurrentUserId() userId: string,
    @Param('folderId', ParseUUIDPipe) folderId: string,
    @Body() body: QuestionDto,
  ) {
    return this.retriever.ask(userId, folderId, body.question);
  }

  @Post('chat/feedback')
  @HttpCode(204)
  feedback(
    @CurrentUserId() userId: string,
    @Param('folderId', ParseUUIDPipe) folderId: string,
    @Body() body: FeedbackDto,
  ) {
    return this.threads.feedback(userId, folderId, body);
  }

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
      const result = await this.threads.chat(userId, folderId, body, {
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
