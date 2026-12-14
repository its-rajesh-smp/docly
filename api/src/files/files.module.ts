import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { DatabaseModule } from '../database/database.module.js';
import { FilesController } from './files.controller.js';
import { FilesService } from './files.service.js';
import { S3Service } from './s3.service.js';

@Module({
  imports: [AuthModule, DatabaseModule],
  controllers: [FilesController],
  providers: [FilesService, S3Service],
})
export class FilesModule {}
