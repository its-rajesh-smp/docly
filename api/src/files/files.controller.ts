import {
  Body,
  Controller,
  Delete,
  Get,
  Header,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import { CurrentUserId, JwtGuard } from '../auth/jwt.guard.js';
import { RenameFileDto, UploadFileDto } from './dto/file.dto.js';
import { FilesService } from './files.service.js';

@Controller()
@UseGuards(JwtGuard)
export class FilesController {
  constructor(private readonly files: FilesService) {}

  /** Request an S3 PUT URL for a new file. */
  @Post('folders/:folderId/files/upload-url')
  @Header('Cache-Control', 'no-store')
  upload(
    @CurrentUserId() userId: string,
    @Param('folderId', ParseUUIDPipe) folderId: string,
    @Body() dto: UploadFileDto,
  ) {
    return this.files.upload(userId, folderId, dto);
  }

  /** List folder contents without exposing signed URLs. */
  @Get('folders/:folderId/files')
  list(
    @CurrentUserId() userId: string,
    @Param('folderId', ParseUUIDPipe) folderId: string,
  ) {
    return this.files.list(userId, folderId);
  }

  /** Validate a completed upload against S3. */
  @Post('files/:id/complete')
  @HttpCode(200)
  complete(
    @CurrentUserId() userId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.files.complete(userId, id);
  }

  /** Start indexing a previously uploaded document. */
  @Post('files/:id/index')
  @HttpCode(202)
  index(
    @CurrentUserId() userId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.files.index(userId, id);
  }

  /** Request an S3 GET URL. */
  @Get('files/:id/download-url')
  @Header('Cache-Control', 'no-store')
  download(
    @CurrentUserId() userId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.files.download(userId, id);
  }

  /** Change a file's display name. */
  @Patch('files/:id')
  rename(
    @CurrentUserId() userId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: RenameFileDto,
  ) {
    return this.files.rename(userId, id, dto.name);
  }

  /** Remove a file and its metadata. */
  @Delete('files/:id')
  @HttpCode(204)
  remove(
    @CurrentUserId() userId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.files.remove(userId, id);
  }
}
