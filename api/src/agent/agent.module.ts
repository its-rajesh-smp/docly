import { GroundedAnswerService } from './grounded-answer.service.js';
import { Module } from '@nestjs/common';
import { LlmModule } from '../llm/llm.module.js';
import { FileModule } from '../file/file.module.js';
import { RetrievalModule } from '../retrieval/retrieval.module.js';
import { AgentToolService } from './agent-tool.service.js';
import { AgentService } from './agent.service.js';

@Module({
  imports: [LlmModule, FileModule, RetrievalModule],
  providers: [GroundedAnswerService, AgentToolService, AgentService],
  exports: [AgentService],
})
export class AgentModule {}
