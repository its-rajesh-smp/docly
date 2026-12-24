import { Module } from '@nestjs/common';
import { LlmModule } from '../llm/llm.module.js';
import { RagRepository } from './rag.repository.js';
import { RagService } from './rag.service.js';
import { ExtractionService } from './extraction.service.js';

@Module({
  imports: [LlmModule],
  providers: [RagRepository, ExtractionService, RagService],
  exports: [RagService],
})
export class RagModule {}
