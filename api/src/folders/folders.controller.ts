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
} from '@nestjs/common';
import { PrismaExceptionFilter } from '../common/filters/prisma-exception.filter.js';
import { CreateFolderDto } from './dto/create-folder.dto.js';
import { UpdateFolderDto } from './dto/update-folder.dto.js';
import { FoldersService } from './folders.service.js';

@Controller('folders')
@UseFilters(PrismaExceptionFilter)
export class FoldersController {
  constructor(private readonly folders: FoldersService) {}

  /** Creates a folder and returns the stored record with HTTP 201. */
  @Post()
  create(@Body() dto: CreateFolderDto) {
    return this.folders.create(dto);
  }

  /** Lists all folders in the shared workspace, newest first. */
  @Get()
  list() {
    return this.folders.list();
  }

  /** Looks up a folder by UUID and returns HTTP 404 if it is missing. */
  @Get(':id')
  get(@Param('id', ParseUUIDPipe) id: string) {
    return this.folders.get(id);
  }

  /** Applies a partial edit and returns the updated folder. */
  @Patch(':id')
  update(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateFolderDto) {
    return this.folders.update(id, dto);
  }

  /** Permanently deletes a folder and returns HTTP 204 with no body. */
  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  remove(@Param('id', ParseUUIDPipe) id: string) {
    return this.folders.remove(id);
  }
}
