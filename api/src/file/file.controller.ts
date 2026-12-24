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
import { RenameFileDto, UploadFileDto } from './file.dto.js';
import { FileService } from './file.service.js';

@Controller('folders/:folderId/files')
@UseGuards(JwtGuard)
export class FileController {
  constructor(private readonly files: FileService) {}

  /** Request an S3 PUT URL for a new file. */
  @Post('upload-url')
  @Header('Cache-Control', 'no-store')
  upload(
    @CurrentUserId() userId: string,
    @Param('folderId', ParseUUIDPipe) folderId: string,
    @Body() dto: UploadFileDto,
  ) {
    return this.files.upload(userId, folderId, dto);
  }

  /** List folder contents without exposing signed URLs. */
  @Get()
  list(
    @CurrentUserId() userId: string,
    @Param('folderId', ParseUUIDPipe) folderId: string,
  ) {
    return this.files.list(userId, folderId);
  }

  /** Validate a completed upload against S3. */
  @Post(':fileId/versions/:versionId/complete')
  @HttpCode(200)
  complete(
    @CurrentUserId() userId: string,
    @Param('folderId', ParseUUIDPipe) folderId: string,
    @Param('fileId', ParseUUIDPipe) fileId: string,
    @Param('versionId', ParseUUIDPipe) versionId: string,
  ) {
    return this.files.complete(userId, folderId, fileId, versionId);
  }

  /** Request an S3 GET URL. */
  @Get(':fileId/versions/:versionId/download-url')
  @Header('Cache-Control', 'no-store')
  download(
    @CurrentUserId() userId: string,
    @Param('folderId', ParseUUIDPipe) folderId: string,
    @Param('fileId', ParseUUIDPipe) fileId: string,
    @Param('versionId', ParseUUIDPipe) versionId: string,
  ) {
    return this.files.download(userId, folderId, fileId, versionId);
  }

  /** Change a file's display name. */
  @Patch(':fileId')
  rename(
    @CurrentUserId() userId: string,
    @Param('folderId', ParseUUIDPipe) folderId: string,
    @Param('fileId', ParseUUIDPipe) fileId: string,
    @Body() dto: RenameFileDto,
  ) {
    return this.files.rename(userId, folderId, fileId, dto.name);
  }

  /** Remove a file and its metadata. */
  @Delete(':fileId')
  @HttpCode(204)
  remove(
    @CurrentUserId() userId: string,
    @Param('folderId', ParseUUIDPipe) folderId: string,
    @Param('fileId', ParseUUIDPipe) fileId: string,
  ) {
    return this.files.remove(userId, folderId, fileId);
  }
}
