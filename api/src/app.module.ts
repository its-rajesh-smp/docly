import { ChatModule } from './chat/chat.module.js';
import { ThreadModule } from './threads/thread.module.js';
import { FilesModule } from './files/files.module.js';
import { AuthModule } from './auth/auth.module.js';
import { Module } from '@nestjs/common';
import { APP_INTERCEPTOR, APP_PIPE } from '@nestjs/core';
import { RequestTimingInterceptor } from './common/interceptors/request-timing.interceptor.js';
import { ZodValidationPipe } from './common/pipes/zod-validation.pipe.js';
import { FoldersModule } from './folders/folders.module.js';

@Module({
  imports: [AuthModule, FoldersModule, FilesModule, ThreadModule, ChatModule],
  controllers: [],
  providers: [
    { provide: APP_PIPE, useClass: ZodValidationPipe },
    { provide: APP_INTERCEPTOR, useClass: RequestTimingInterceptor },
  ],
})
export class AppModule {}
