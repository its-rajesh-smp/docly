import { AuthModule } from '../auth/auth.module.js';
import { Module } from '@nestjs/common';
import { DatabaseModule } from '../database/database.module.js';
import { FolderController } from './folder.controller.js';
import { FolderService } from './folder.service.js';
import { FolderRepository } from './folder.repository.js';

@Module({
  controllers: [FolderController],
  imports: [DatabaseModule, AuthModule],
  providers: [FolderRepository, FolderService],
  exports: [FolderService],
})
export class FolderModule {}
