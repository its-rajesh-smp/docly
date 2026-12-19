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
import { NameDto } from './thread.dto.js';

@Controller('folders/:folderId')
@UseGuards(JwtGuard)
export class ThreadController {
  constructor(private readonly threads: ThreadService) {}

  @Get('threads')
  @Header('Cache-Control', 'no-store')
  list(
    @CurrentUserId() user: string,
    @Param('folderId', ParseUUIDPipe) folder: string,
  ) {
    return this.threads.list(user, folder);
  }

  @Post('threads')
  create(
    @CurrentUserId() user: string,
    @Param('folderId', ParseUUIDPipe) folder: string,
    @Body() body: NameDto,
  ) {
    return this.threads.create(user, folder, body.name);
  }

  @Get('threads/:id')
  @Header('Cache-Control', 'no-store')
  read(
    @CurrentUserId() user: string,
    @Param('folderId', ParseUUIDPipe) folder: string,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.threads.read(user, folder, id);
  }

  @Patch('threads/:id')
  @HttpCode(204)
  rename(
    @CurrentUserId() user: string,
    @Param('folderId', ParseUUIDPipe) folder: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: NameDto,
  ) {
    return this.threads.rename(user, folder, id, body.name);
  }

  @Delete('threads/:id')
  @HttpCode(204)
  remove(
    @CurrentUserId() user: string,
    @Param('folderId', ParseUUIDPipe) folder: string,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.threads.remove(user, folder, id);
  }
}
