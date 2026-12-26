import { Module } from '@nestjs/common';
import { StorageModule } from '../storage/storage.module.js';
import { DebugService } from './debug.service.js';

@Module({
  imports: [StorageModule],
  providers: [DebugService],
  exports: [DebugService],
})
export class DebugModule {}
