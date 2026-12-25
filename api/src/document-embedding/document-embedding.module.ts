import { Module } from '@nestjs/common';
import { DocumentEmbeddingRepository } from './document-embedding.repository.js';
import { DocumentEmbeddingService } from './document-embedding.service.js';

@Module({
  providers: [DocumentEmbeddingRepository, DocumentEmbeddingService],
  exports: [DocumentEmbeddingService],
})
export class DocumentEmbeddingModule {}
