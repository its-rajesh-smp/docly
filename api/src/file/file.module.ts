import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { DatabaseModule } from '../database/database.module.js';
import { DebugModule } from '../debug/debug.module.js';
import { DocumentEmbeddingModule } from '../document-embedding/document-embedding.module.js';
import { RagModule } from '../rag/rag.module.js';
import { StorageModule } from '../storage/storage.module.js';
import { FileController } from './file.controller.js';
import { FileService } from './file.service.js';
import { FolderModule } from '../folder/folder.module.js';
import { FileRepository } from './file.repository.js';

@Module({
  imports: [
    AuthModule,
    DatabaseModule,
    DocumentEmbeddingModule,
    FolderModule,
    StorageModule,
    RagModule,
    DebugModule,
  ],
  controllers: [FileController],
  providers: [FileRepository, FileService],
  exports: [FileService],
})
export class FileModule {}
