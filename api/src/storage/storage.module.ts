import { Module } from '@nestjs/common';
import { S3Service } from './s3.service.js';
import { S3Repository } from './s3.repository.js';

@Module({
  imports: [],
  controllers: [],
  providers: [S3Repository, S3Service],
  exports: [S3Service],
})
export class StorageModule {}
