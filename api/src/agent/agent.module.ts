import { Module } from '@nestjs/common';
import { LlmModule } from '../llm/llm.module.js';
import { AgentService } from './agent.service.js';

@Module({
  imports: [LlmModule],
  providers: [AgentService],
  exports: [AgentService],
})
export class AgentModule {}
