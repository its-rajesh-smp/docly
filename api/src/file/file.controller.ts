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
  StreamableFile,
  UseFilters,
  UseGuards,
} from '@nestjs/common';
import { CurrentUserId, JwtGuard } from '../auth/jwt.guard.js';
import { PrismaExceptionFilter } from '../common/filters/prisma-exception.filter.js';
import { UpdateFileDto, UploadFileDto } from './file.dto.js';
import { FileService } from './file.service.js';

@Controller('folders/:folderId/files')
@UseFilters(PrismaExceptionFilter)
@UseGuards(JwtGuard)
export class FileController {
  constructor(private readonly files: FileService) {}

  /**
   * Request an S3 PUT URL for a new file.
   * @param userId ID of the signed-in user.
   * @param folderId ID of the containing folder.
   * @param dto File metadata.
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
   * Verifies S3 metadata and completes the upload.
   * @param userId ID of the signed-in user.
   * @param folderId ID of the containing folder.
   * @param fileId ID of the file.
   */
  @Post(':fileId/complete')
  @HttpCode(200)
  complete(
    @CurrentUserId() userId: string,
    @Param('folderId', ParseUUIDPipe) folderId: string,
    @Param('fileId', ParseUUIDPipe) fileId: string,
  ) {
    return this.files.complete(userId, folderId, fileId);
  }

  /**
   * Download the PDF's Markdown report with embedded images.
   * @param userId Signed-in user.
   * @param folderId Containing folder.
   * @param fileId Original PDF identifier.
   */
  @Get(':fileId/debug')
  @Header('Cache-Control', 'private, no-store')
  async debug(
    @CurrentUserId() userId: string,
    @Param('folderId', ParseUUIDPipe) folderId: string,
    @Param('fileId', ParseUUIDPipe) fileId: string,
  ) {
    const { name, bytes } = await this.files.downloadDebug(
      userId,
      folderId,
      fileId,
    );
    const encoded = encodeURIComponent(name).replace(/'/g, '%27');

    return new StreamableFile(bytes, {
      type: 'text/markdown; charset=utf-8',
      disposition: `attachment; filename="file_debug.md"; filename*=UTF-8''${encoded}`,
    });
  }

  /**
   * Regenerate the PDF's extracted images and debug report.
   * @param userId Signed-in user.
   * @param folderId Containing folder.
   * @param fileId Original PDF identifier.
   */
  @Post(':fileId/reprocess')
  @HttpCode(204)
  reprocess(
    @CurrentUserId() userId: string,
    @Param('folderId', ParseUUIDPipe) folderId: string,
    @Param('fileId', ParseUUIDPipe) fileId: string,
  ) {
    return this.files.reprocess(userId, folderId, fileId);
  }

  /**
   * Request an S3 GET URL.
   * @param userId ID of the signed-in user.
   * @param folderId ID of the containing folder.
   * @param fileId ID of the file.
   */
  @Get(':fileId/download-url')
  @Header('Cache-Control', 'no-store')
  download(
    @CurrentUserId() userId: string,
    @Param('folderId', ParseUUIDPipe) folderId: string,
    @Param('fileId', ParseUUIDPipe) fileId: string,
  ) {
    return this.files.download(userId, folderId, fileId);
  }

  /**
   * Change a file's display name.
   * @param userId ID of the signed-in user.
   * @param folderId ID of the containing folder.
   * @param fileId ID of the file.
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
   * @param fileId ID of the file.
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
