import {
  Body,
  Controller,
  Delete,
  Get,
  Header,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import { CurrentUserId, JwtGuard } from '../auth/jwt.guard.js';
import { ThreadTitleDto } from './thread.dto.js';
import { ThreadService } from './thread.service.js';

@Controller('folders/:folderId/threads')
@UseGuards(JwtGuard)
export class ThreadController {
  constructor(private readonly threads: ThreadService) {}

  @Get()
  @Header('Cache-Control', 'no-store')
  list(
    @CurrentUserId() user: string,
    @Param('folderId', ParseUUIDPipe) folder: string,
  ) {
    return this.threads.list(user, folder);
  }

  @Post()
  create(
    @CurrentUserId() user: string,
    @Param('folderId', ParseUUIDPipe) folder: string,
    @Body() body: ThreadTitleDto,
  ) {
    return this.threads.create(user, folder, body.title);
  }

  @Patch(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  rename(
    @CurrentUserId() user: string,
    @Param('folderId', ParseUUIDPipe) folder: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: ThreadTitleDto,
  ) {
    return this.threads.rename(user, folder, id, body.title);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  remove(
    @CurrentUserId() user: string,
    @Param('folderId', ParseUUIDPipe) folder: string,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.threads.remove(user, folder, id);
  }
}
