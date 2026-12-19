import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { DatabaseModule } from '../database/database.module.js';
import { RagModule } from '../rag/rag.module.js';
import { StorageModule } from './storage.module.js';
import { FilesController } from './files.controller.js';
import { FilesService } from './files.service.js';

@Module({
  imports: [AuthModule, DatabaseModule, RagModule, StorageModule],
  controllers: [FilesController],
  providers: [FilesService],
  exports: [],
})
export class FilesModule {}
