import {
  Body,
  Get,
  Patch,
  Delete,
  Controller,
  Header,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
  UseGuards,
} from '@nestjs/common';
import { CurrentUserId, JwtGuard } from '../auth/jwt.guard.js';
import { ThreadService } from './thread.service.js';
import { TitleDto } from './thread.dto.js';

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
    @Body() body: TitleDto,
  ) {
    return this.threads.create(user, folder, body.title);
  }

  @Get(':id')
  @Header('Cache-Control', 'no-store')
  read(
    @CurrentUserId() user: string,
    @Param('folderId', ParseUUIDPipe) folder: string,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.threads.read(user, folder, id);
  }

  @Patch(':id')
  @HttpCode(204)
  rename(
    @CurrentUserId() user: string,
    @Param('folderId', ParseUUIDPipe) folder: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: TitleDto,
  ) {
    return this.threads.rename(user, folder, id, body.title);
  }

  @Delete(':id')
  @HttpCode(204)
  remove(
    @CurrentUserId() user: string,
    @Param('folderId', ParseUUIDPipe) folder: string,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.threads.remove(user, folder, id);
  }
}
