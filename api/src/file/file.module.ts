import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { DatabaseModule } from '../database/database.module.js';
import { RagModule } from '../rag/rag.module.js';
import { StorageModule } from '../storage/storage.module.js';
import { FileController } from './file.controller.js';
import { FileService } from './file.service.js';
import { FolderService } from '../folder/folder.service.js';

@Module({
  imports: [AuthModule, DatabaseModule, RagModule, StorageModule],
  controllers: [FileController],
  providers: [FileService, FolderService],
  exports: [],
})
export class FileModule {}
