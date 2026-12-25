import { StorageModule } from '../storage/storage.module.js';
import { TableRetrievalService } from './table-retrieval.service.js';
import { Module } from '@nestjs/common';
import { DatabaseModule } from '../database/database.module.js';
import { LlmModule } from '../llm/llm.module.js';
import { RetrievalRepository } from './retrieval.repository.js';
import { RetrievalService } from './retrieval.service.js';

@Module({
  imports: [DatabaseModule, LlmModule, StorageModule],
  providers: [TableRetrievalService, RetrievalRepository, RetrievalService],
  exports: [TableRetrievalService, RetrievalService],
})
export class RetrievalModule {}
