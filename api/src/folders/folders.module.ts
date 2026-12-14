import { Module } from '@nestjs/common';
import { PrismaService } from '../database/prisma.service.js';
import { FoldersController } from './folders.controller.js';
import { FoldersService } from './folders.service.js';

@Module({
  controllers: [FoldersController],
  providers: [PrismaService, FoldersService],
})
export class FoldersModule {}
