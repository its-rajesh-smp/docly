import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { DatabaseModule } from '../database/database.module.js';
import { RagModule } from '../rag/rag.module.js';
import { ThreadController } from './thread.controller.js';
import { ThreadService } from './thread.service.js';

@Module({
  imports: [AuthModule, DatabaseModule, RagModule],
  controllers: [ThreadController],
  providers: [ThreadService],
  exports: [],
})
export class ThreadModule {}
