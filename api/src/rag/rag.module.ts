import { Module } from '@nestjs/common';
import { DebugModule } from '../debug/debug.module.js';
import { ExtractionModule } from '../extraction/extraction.module.js';
import { LlmModule } from '../llm/llm.module.js';
import { StorageModule } from '../storage/storage.module.js';
import { RagService } from './rag.service.js';

@Module({
  imports: [ExtractionModule, StorageModule, DebugModule, LlmModule],
  providers: [RagService],
  exports: [RagService],
})
export class RagModule {}
