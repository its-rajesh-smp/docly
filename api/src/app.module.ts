import { ConfigModule } from '@nestjs/config';
import { validateEnv } from './config/utils/config.util.js';
import { HealthController } from './health/health.controller.js';
import { FileModule } from './file/file.module.js';
import { AuthModule } from './auth/auth.module.js';
import { Module } from '@nestjs/common';
import { APP_INTERCEPTOR, APP_PIPE } from '@nestjs/core';
import { RequestTimingInterceptor } from './common/interceptors/request-timing.interceptor.js';
import { ZodValidationPipe } from './common/pipes/zod-validation.pipe.js';
import { FolderModule } from './folder/folder.module.js';
import { ThreadModule } from './thread/thread.module.js';
import { ChatFeedbackModule } from './chat-feedback/chat-feedback.module.js';
import { ChatModule } from './chat/chat.module.js';
import { AgentModule } from './agent/agent.module.js';

@Module({
  controllers: [HealthController],
  imports: [
    ConfigModule.forRoot({ isGlobal: true, validate: validateEnv }),
    AuthModule,
    AgentModule,
    FolderModule,
    FileModule,
    ThreadModule,
    ChatModule,
    ChatFeedbackModule,
  ],
  providers: [
    { provide: APP_PIPE, useClass: ZodValidationPipe },
    { provide: APP_INTERCEPTOR, useClass: RequestTimingInterceptor },
  ],
})
export class AppModule {}
