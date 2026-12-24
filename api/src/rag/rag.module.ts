import { Module } from '@nestjs/common';
import { DatabaseModule } from '../database/database.module.js';
import { LlmModule } from '../llm/llm.module.js';
import { RagRepository } from './rag.repository.js';
import { RagService } from './rag.service.js';
import { ExtractionService } from './extraction.service.js';
import { TableRepository } from './table.repository.js';
import { TableService } from './table.service.js';

@Module({
  imports: [DatabaseModule, LlmModule],
  providers: [
    RagRepository,
    ExtractionService,
    RagService,
    TableRepository,
    TableService,
  ],
  exports: [RagService, TableService],
})
export class RagModule {}
