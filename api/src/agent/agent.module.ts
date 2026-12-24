import { Module } from '@nestjs/common';
import { LlmModule } from '../llm/llm.module.js';
import { FileModule } from '../file/file.module.js';
import { RagModule } from '../rag/rag.module.js';
import { AgentToolService } from './agent-tool.service.js';
import { AgentService } from './agent.service.js';

@Module({
  imports: [LlmModule, FileModule, RagModule],
  providers: [AgentToolService, AgentService],
  exports: [AgentService],
})
export class AgentModule {}
