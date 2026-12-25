import { Module } from '@nestjs/common';
import { DocumentTableRowRepository } from './document-table-row.repository.js';
import { DocumentTableRowService } from './document-table-row.service.js';

@Module({
  providers: [DocumentTableRowRepository, DocumentTableRowService],
  exports: [DocumentTableRowService],
})
export class DocumentTableRowModule {}
