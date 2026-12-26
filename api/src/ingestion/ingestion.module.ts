import { Module } from '@nestjs/common';
import { ImageProcessingService } from './image-processing.service.js';
import { IngestionService } from './ingestion.service.js';

@Module({
  providers: [ImageProcessingService, IngestionService],
  exports: [IngestionService],
})
export class IngestionModule {}
