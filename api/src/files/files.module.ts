import { ThreadService } from '../rag/thread.service.js';
import { RetrieverController } from '../rag/retriever.controller.js';
import { RetrieverService } from '../rag/retriever.service.js';
import { RagService } from '../rag/rag.service.js';
import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { DatabaseModule } from '../database/database.module.js';
import { FilesController } from './files.controller.js';
import { FilesService } from './files.service.js';
import { S3Service } from './s3.service.js';

@Module({
  imports: [AuthModule, DatabaseModule],
  controllers: [FilesController, RetrieverController],
  providers: [
    ThreadService,
    FilesService,
    S3Service,
    RagService,
    RetrieverService,
  ],
})
export class FilesModule {}
