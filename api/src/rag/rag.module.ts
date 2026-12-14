import { Module } from '@nestjs/common';
import { DatabaseModule } from '../database/database.module.js';
import { AuthModule } from '../auth/auth.module.js';
import { S3Service } from '../files/s3.service.js';
import { ChatController } from './chat.controller.js';
import { ChatService } from './chat.service.js';
import { IndexerService } from './indexer.service.js';
import { GeminiService } from './gemini.service.js';

@Module({
  imports: [DatabaseModule, AuthModule],
  controllers: [ChatController],
  providers: [S3Service, ChatService, IndexerService, GeminiService],
  exports: [S3Service],
})
export class RagModule {}
