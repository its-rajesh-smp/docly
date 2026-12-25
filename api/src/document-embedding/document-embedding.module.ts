import { Module } from '@nestjs/common';
import { DocumentTableRowModule } from '../document-table-row/document-table-row.module.js';
import { DocumentEmbeddingRepository } from './document-embedding.repository.js';
import { DocumentEmbeddingService } from './document-embedding.service.js';

@Module({
  imports: [DocumentTableRowModule],
  providers: [DocumentEmbeddingRepository, DocumentEmbeddingService],
  exports: [DocumentEmbeddingService],
})
export class DocumentEmbeddingModule {}
