import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { DatabaseModule } from '../database/database.module.js';
import { FilesController } from './files.controller.js';
import { FilesService } from './files.service.js';
import { RagModule } from '../rag/rag.module.js';

@Module({
  imports: [AuthModule, DatabaseModule, RagModule],
  controllers: [FilesController],
  providers: [FilesService],
})
export class FilesModule {}
