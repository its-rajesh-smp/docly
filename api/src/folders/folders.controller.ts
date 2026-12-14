import { CurrentUserId, JwtGuard } from '../auth/jwt.guard.js';
import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  UseFilters,
  UseGuards,
} from '@nestjs/common';
import { PrismaExceptionFilter } from '../common/filters/prisma-exception.filter.js';
import { CreateFolderDto } from './dto/create-folder.dto.js';
import { UpdateFolderDto } from './dto/update-folder.dto.js';
import { FoldersService } from './folders.service.js';

@Controller('folders')
@UseFilters(PrismaExceptionFilter)
@UseGuards(JwtGuard)
export class FoldersController {
  constructor(private readonly folders: FoldersService) {}

  /** Creates a folder and returns the stored record with HTTP 201. */
  @Post()
  create(@CurrentUserId() userId: string, @Body() dto: CreateFolderDto) {
    return this.folders.create(userId, dto);
  }

  /** Lists the signed-in user's folders, newest first. */
  @Get()
  list(@CurrentUserId() userId: string) {
    return this.folders.list(userId);
  }

  /** Looks up a folder by UUID and returns HTTP 404 if it is missing. */
  @Get(':id')
  get(@CurrentUserId() userId: string, @Param('id', ParseUUIDPipe) id: string) {
    return this.folders.get(userId, id);
  }

  /** Applies a partial edit and returns the updated folder. */
  @Patch(':id')
  update(
    @CurrentUserId() userId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateFolderDto,
  ) {
    return this.folders.update(userId, id, dto);
  }

  /** Permanently deletes a folder and returns HTTP 204 with no body. */
  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  remove(
    @CurrentUserId() userId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.folders.remove(userId, id);
  }
}
