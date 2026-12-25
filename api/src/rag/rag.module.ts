import { Module } from '@nestjs/common';
import { ExtractionModule } from '../extraction/extraction.module.js';
import { StorageModule } from '../storage/storage.module.js';
import { RagService } from './rag.service.js';

@Module({
  imports: [ExtractionModule, StorageModule],
  providers: [RagService],
  exports: [RagService],
})
export class RagModule {}
