import { type ArgumentsHost, Catch, NotFoundException } from '@nestjs/common';
import { BaseExceptionFilter } from '@nestjs/core';
import { Prisma } from '../../generated/prisma/client.js';

@Catch(Prisma.PrismaClientKnownRequestError)
export class PrismaExceptionFilter extends BaseExceptionFilter {
  override catch(
    error: Prisma.PrismaClientKnownRequestError,
    host: ArgumentsHost,
  ) {
    if (error.code === 'P2025') {
      return super.catch(new NotFoundException('Folder not found'), host);
    }

    return super.catch(error, host);
  }
}
