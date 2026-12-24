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
import { CreateFolderDto, UpdateFolderDto } from './folder.dto.js';
import { FolderService } from './folder.service.js';

@Controller('folders')
@UseFilters(PrismaExceptionFilter)
@UseGuards(JwtGuard)
export class FolderController {
  constructor(private readonly folders: FolderService) {}

  /**
   * Creates a folder and returns the stored record with HTTP 201.
   * @param userId ID of the signed-in user.
   * @param dto Folder name and optional description.
   */
  @Post()
  create(@CurrentUserId() userId: string, @Body() dto: CreateFolderDto) {
    return this.folders.create(userId, dto);
  }

  /**
   * Lists the signed-in user's folders, newest first.
   * @param userId ID of the signed-in user.
   */
  @Get()
  list(@CurrentUserId() userId: string) {
    return this.folders.getAll(userId);
  }

  /**
   * Looks up a folder by UUID and returns HTTP 404 if it is missing.
   * @param userId ID of the signed-in user.
   * @param id ID of the requested folder.
   */
  @Get(':id')
  get(@CurrentUserId() userId: string, @Param('id', ParseUUIDPipe) id: string) {
    return this.folders.get(userId, id);
  }

  /**
   * Applies a partial edit and returns the updated folder.
   * @param userId ID of the signed-in user.
   * @param id ID of the requested folder.
   * @param dto Folder fields to change.
   */
  @Patch(':id')
  update(
    @CurrentUserId() userId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateFolderDto,
  ) {
    return this.folders.update(userId, id, dto);
  }

  /**
   * Permanently deletes a folder and returns HTTP 204 with no body.
   * @param userId ID of the signed-in user.
   * @param id ID of the requested folder.
   */
  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  remove(
    @CurrentUserId() userId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.folders.remove(userId, id);
  }
}
