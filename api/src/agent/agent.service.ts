import {
  BadRequestException,
  Injectable,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ToolLoopAgent, type ModelMessage } from 'ai';
import { LlmService } from '../llm/llm.service.js';
import { SYSTEM_PROMPT } from './agent.prompts.js';

@Injectable()
export class AgentService {
  constructor(private readonly llm: LlmService) {}

  /**
   * Answers the current question using the supplied conversation history.
   * @param question Current user message.
   * @param history Previous messages in chronological order.
   * @returns The complete answer as plain text.
   * @throws BadRequestException if the question is blank.
   * @throws ServiceUnavailableException if the model cannot provide an answer.
   */
  async runAgent(
    question: string,
    history: ModelMessage[] = [],
  ): Promise<string> {
    const prompt = question.trim();
    if (!prompt) throw new BadRequestException('Question is required');

    const agent = new ToolLoopAgent({
      model: this.llm.chatModel(),
      instructions: SYSTEM_PROMPT,
    });

    try {
      const { text } = await agent.generate({
        messages: [...history, { role: 'user', content: prompt }],
        abortSignal: AbortSignal.timeout(45000),
      });
      const answer = text.trim();
      if (!answer) throw new Error('Empty model response');
      return answer;
    } catch {
      throw new ServiceUnavailableException('Unable to generate an answer');
    }
  }
}
