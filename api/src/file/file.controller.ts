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
import { UpdateFileDto, UploadFileDto } from './file.dto.js';
import { FileService } from './file.service.js';

@Controller('folders/:folderId/files')
@UseGuards(JwtGuard)
export class FileController {
  constructor(private readonly files: FileService) {}

  /**
   * Request an S3 PUT URL for a new file.
   * @param userId ID of the signed-in user.
   * @param folderId ID of the containing folder.
   * @param dto File metadata and optional replacement ID.
   */
  @Post('upload-url')
  @Header('Cache-Control', 'no-store')
  upload(
    @CurrentUserId() userId: string,
    @Param('folderId', ParseUUIDPipe) folderId: string,
    @Body() dto: UploadFileDto,
  ) {
    return this.files.upload(userId, folderId, dto);
  }

  /**
   * List folder contents without exposing signed URLs.
   * @param userId ID of the signed-in user.
   * @param folderId ID of the containing folder.
   */
  @Get()
  list(
    @CurrentUserId() userId: string,
    @Param('folderId', ParseUUIDPipe) folderId: string,
  ) {
    return this.files.list(userId, folderId);
  }

  /**
   * Verifies the upload and indexes its contents before completing the version.
   * @param userId ID of the signed-in user.
   * @param folderId ID of the containing folder.
   * @param fileId ID shared by all versions of the file.
   * @param versionId ID of the specific file version.
   */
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

  /**
   * Request an S3 GET URL.
   * @param userId ID of the signed-in user.
   * @param folderId ID of the containing folder.
   * @param fileId ID shared by all versions of the file.
   * @param versionId ID of the specific file version.
   */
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

  /**
   * Change a file's display name.
   * @param userId ID of the signed-in user.
   * @param folderId ID of the containing folder.
   * @param fileId ID shared by all versions of the file.
   * @param dto New display name for the file.
   */
  @Patch(':fileId')
  rename(
    @CurrentUserId() userId: string,
    @Param('folderId', ParseUUIDPipe) folderId: string,
    @Param('fileId', ParseUUIDPipe) fileId: string,
    @Body() dto: UpdateFileDto,
  ) {
    return this.files.rename(userId, folderId, fileId, dto.name);
  }

  /**
   * Remove a file and its metadata.
   * @param userId ID of the signed-in user.
   * @param folderId ID of the containing folder.
   * @param fileId ID shared by all versions of the file.
   */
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
