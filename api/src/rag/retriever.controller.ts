import {
  Body,
  Controller,
  Header,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
  UseGuards,
} from '@nestjs/common';
import { z } from 'zod';
import { CurrentUserId, JwtGuard } from '../auth/jwt.guard.js';
import { RetrieverService } from './retriever.service.js';

class QuestionDto {
  static readonly schema = z.strictObject({
    question: z.string().trim().min(1).max(2000),
  });
  declare question: string;
}

@Controller('folders/:folderId')
@UseGuards(JwtGuard)
export class RetrieverController {
  constructor(private readonly retriever: RetrieverService) {}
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
}
