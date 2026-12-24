import {
  BadRequestException,
  Injectable,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ToolLoopAgent, stepCountIs, type ModelMessage } from 'ai';
import { LlmService } from '../llm/llm.service.js';
import type { FolderScope } from '../rag/rag.types.js';
import { AgentToolService } from './agent-tool.service.js';
import { SYSTEM_PROMPT } from './agent.prompts.js';

const MAX_AGENT_STEPS = 5;

@Injectable()
export class AgentService {
  constructor(
    private readonly llm: LlmService,
    private readonly agentTools: AgentToolService,
  ) {}

  /**
   * Answers the question with access to the current folder's document tools.
   * @param scope Authenticated owner and folder of the verified thread.
   * @param question Current user message.
   * @param history Previous messages in chronological order.
   * @returns The answer and the file IDs retrieved for this question.
   * @throws BadRequestException if the question is blank.
   * @throws ServiceUnavailableException if the model cannot provide an answer.
   */
  async runAgent(
    scope: FolderScope,
    question: string,
    history: ModelMessage[] = [],
  ) {
    const prompt = question.trim();

    if (!prompt) throw new BadRequestException('Question is required');

    const { tools, sourceFileIds } = this.agentTools.create(scope);

    const agent = new ToolLoopAgent({
      model: this.llm.chatModel(),
      instructions: SYSTEM_PROMPT,
      tools,
      stopWhen: stepCountIs(MAX_AGENT_STEPS),

      // Reserve the final step for the answer.
      prepareStep: ({ stepNumber }) =>
        stepNumber === MAX_AGENT_STEPS - 1 ? { toolChoice: 'none' } : {},
    });

    try {
      const { text } = await agent.generate({
        messages: [...history, { role: 'user', content: prompt }],
        abortSignal: AbortSignal.timeout(45000),
      });

      const answer = text.trim();

      if (!answer) throw new Error('Empty model response');

      return { answer, sourceFileIds: [...sourceFileIds] };
    } catch {
      throw new ServiceUnavailableException('Unable to generate an answer');
    }
  }
}
