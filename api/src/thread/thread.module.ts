import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { DatabaseModule } from '../database/database.module.js';
import { FolderModule } from '../folder/folder.module.js';
import { ThreadController } from './thread.controller.js';
import { ThreadRepository } from './thread.repository.js';
import { ThreadService } from './thread.service.js';

@Module({
  imports: [AuthModule, DatabaseModule, FolderModule],
  controllers: [ThreadController],
  providers: [ThreadRepository, ThreadService],
  exports: [ThreadService],
})
export class ThreadModule {}
