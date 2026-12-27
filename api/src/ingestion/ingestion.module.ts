import { Module } from '@nestjs/common';
import { DatabaseModule } from '../database/database.module.js';
import { LlmModule } from '../llm/llm.module.js';
import { PromptModule } from '../prompts/prompt.module.js';
import { StorageModule } from '../storage/storage.module.js';
import { DocumentEmbeddingRepository } from './document-embedding.repository.js';
import { DocumentEmbeddingService } from './document-embedding.service.js';
import { TextChunkingService } from './text-chunking.service.js';
import { DocumentImageRepository } from './document-image.repository.js';
import { DocumentImageService } from './document-image.service.js';
import { DocumentPageRepository } from './document-page.repository.js';
import { DocumentPageService } from './document-page.service.js';
import { DocumentTableRowRepository } from './document-table-row.repository.js';
import { DocumentTableRowService } from './document-table-row.service.js';
import { ImageProcessingService } from './image-processing.service.js';
import { ImageChunkingService } from './image-chunking.service.js';
import { IngestionService } from './ingestion.service.js';
import { TableAnalysisService } from './table-analysis.service.js';
import { TableChunkingService } from './table-chunking.service.js';
import { VectorImageService } from './vector-image.service.js';

@Module({
  imports: [DatabaseModule, StorageModule, LlmModule, PromptModule],
  providers: [
    DocumentEmbeddingRepository,
    DocumentEmbeddingService,
    TextChunkingService,
    DocumentImageRepository,
    DocumentImageService,
    DocumentPageRepository,
    DocumentPageService,
    DocumentTableRowRepository,
    DocumentTableRowService,
    ImageProcessingService,
    ImageChunkingService,
    TableAnalysisService,
    TableChunkingService,
    VectorImageService,
    IngestionService,
  ],
  exports: [IngestionService],
})
export class IngestionModule {}
