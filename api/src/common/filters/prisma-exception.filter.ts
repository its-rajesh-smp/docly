import {
  type ArgumentsHost,
  ConflictException,
  Catch,
  NotFoundException,
} from '@nestjs/common';
import { BaseExceptionFilter } from '@nestjs/core';
import { Prisma } from '../../generated/prisma/client.js';

@Catch(Prisma.PrismaClientKnownRequestError)
export class PrismaExceptionFilter extends BaseExceptionFilter {
  /**
   * Maps foreign key and missing record errors to HTTP responses and delegates other errors
   * to Nest.
   * @param error Known Prisma request error.
   * @param host Request context for the exception response.
   */
  override catch(
    error: Prisma.PrismaClientKnownRequestError,
    host: ArgumentsHost,
  ) {
    if (error.code === 'P2003')
      return super.catch(
        new ConflictException('Remove files before deleting the folder'),
        host,
      );
    if (error.code === 'P2025') {
      return super.catch(new NotFoundException('Folder not found'), host);
    }

    return super.catch(error, host);
  }
}
