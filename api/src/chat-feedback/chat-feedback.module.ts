import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { DatabaseModule } from '../database/database.module.js';
import { ChatFeedbackController } from './chat-feedback.controller.js';
import { ChatFeedbackRepository } from './chat-feedback.repository.js';
import { ChatFeedbackService } from './chat-feedback.service.js';

@Module({
  imports: [AuthModule, DatabaseModule],
  controllers: [ChatFeedbackController],
  providers: [ChatFeedbackRepository, ChatFeedbackService],
})
export class ChatFeedbackModule {}
