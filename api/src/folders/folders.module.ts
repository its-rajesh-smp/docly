import { AuthModule } from '../auth/auth.module.js';
import { Module } from '@nestjs/common';
import { DatabaseModule } from '../database/database.module.js';
import { FoldersController } from './folders.controller.js';
import { FoldersService } from './folders.service.js';

@Module({
  controllers: [FoldersController],
  imports: [DatabaseModule, AuthModule],
  providers: [FoldersService],
})
export class FoldersModule {}
