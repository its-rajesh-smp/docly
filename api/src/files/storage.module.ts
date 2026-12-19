import { Module } from '@nestjs/common';
import { S3Service } from './s3.service.js';

@Module({
  imports: [],
  controllers: [],
  providers: [S3Service],
  exports: [S3Service],
})
export class StorageModule {}
