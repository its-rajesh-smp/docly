import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import { CurrentUserId, JwtGuard } from '../auth/jwt.guard.js';
import { UpdateThreadDto } from './thread.dto.js';
import { ThreadService } from './thread.service.js';

@Controller('folders/:folderId/threads')
@UseGuards(JwtGuard)
export class ThreadController {
  constructor(private readonly threads: ThreadService) {}

  /**
   * Lists thread IDs and titles for a folder.
   * @param userId ID of the signed-in user.
   * @param folderId ID of the containing folder.
   */
  @Get()
  list(
    @CurrentUserId() userId: string,
    @Param('folderId', ParseUUIDPipe) folderId: string,
  ) {
    return this.threads.list(userId, folderId);
  }

  /**
   * Creates a thread with the default title.
   * @param userId ID of the signed-in user.
   * @param folderId ID of the containing folder.
   */
  @Post()
  create(
    @CurrentUserId() userId: string,
    @Param('folderId', ParseUUIDPipe) folderId: string,
  ) {
    return this.threads.create(userId, folderId);
  }

  /**
   * Changes the title of a thread in the requested folder.
   * @param userId ID of the signed-in user.
   * @param folderId ID of the containing folder.
   * @param threadId ID of the thread to rename.
   * @param dto Validated title change.
   */
  @Patch(':threadId')
  update(
    @CurrentUserId() userId: string,
    @Param('folderId', ParseUUIDPipe) folderId: string,
    @Param('threadId', ParseUUIDPipe) threadId: string,
    @Body() dto: UpdateThreadDto,
  ) {
    return this.threads.update(userId, folderId, threadId, dto);
  }

  /**
   * Deletes a chat and its messages and feedback.
   * @param userId ID of the signed-in user.
   * @param folderId ID of the containing folder.
   * @param threadId ID of the thread to delete.
   */
  @Delete(':threadId')
  @HttpCode(204)
  remove(
    @CurrentUserId() userId: string,
    @Param('folderId', ParseUUIDPipe) folderId: string,
    @Param('threadId', ParseUUIDPipe) threadId: string,
  ) {
    return this.threads.remove(userId, folderId, threadId);
  }
}
