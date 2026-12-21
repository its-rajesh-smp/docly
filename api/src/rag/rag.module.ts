import { Module } from '@nestjs/common';
import { DatabaseModule } from '../database/database.module.js';
import { StorageModule } from '../storage/storage.module.js';
import { RagService } from './rag.service.js';
import { RetrieverService } from './retrieval/retriever.service.js';

@Module({
  imports: [DatabaseModule, StorageModule],
  controllers: [],
  providers: [RagService, RetrieverService],
  exports: [RagService, RetrieverService],
})
export class RagModule {}
