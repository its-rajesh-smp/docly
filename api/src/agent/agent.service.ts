import { GroundedAnswerService } from './grounded-answer.service.js';
import {
  BadRequestException,
  Injectable,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ToolLoopAgent, stepCountIs, type ModelMessage } from 'ai';
import { LlmService } from '../llm/llm.service.js';
import { AgentToolService } from './agent-tool.service.js';
import type { FolderScope } from '../retrieval/retrieval.types.js';
import { SYSTEM_PROMPT } from './agent.prompts.js';
import { forwardAgentEvents } from './utils/agent.util.js';

const MAX_AGENT_STEPS = 8;

export interface AgentStream {
  signal: AbortSignal;
  emit: (event: 'status' | 'delta', value: string) => void;
}

@Injectable()
export class AgentService {
  constructor(
    private readonly llm: LlmService,
    private readonly agentTools: AgentToolService,
    private readonly grounded: GroundedAnswerService,
  ) {}

  /**
   * Answers the question with access to the current folder's document tools.
   * @param scope Authenticated owner and folder of the verified thread.
   * @param question Current user message.
   * @param history Previous messages in chronological order.
   * @param stream Progress listener and client cancellation signal.
   * @returns The answer and the file IDs retrieved for this question.
   * @throws BadRequestException if the question is blank.
   * @throws ServiceUnavailableException if the model cannot provide an answer.
   */
  async runAgent(
    scope: FolderScope,
    question: string,
    history: ModelMessage[],
    stream: AgentStream,
  ) {
    const prompt = question.trim();

    if (!prompt) throw new BadRequestException('Question is required');

    const fileIds = await this.agentTools.namedFiles(scope, prompt);

    if (!fileIds) {
      const answer =
        'I could not identify the requested file in this folder. Please check its name.';

      stream.emit('delta', answer);

      return { answer, sourceFileIds: [] as string[] };
    }

    const { tools, evidence } = this.agentTools.create(scope);

    evidence.fileIds = fileIds;

    // A preview cannot answer an aggregate. Keep discovery available while
    // reserving the actual computation for a full-table query.
    const aggregate =
      /\b(sum|average|avg|maximum|minimum|total|group by)\b/i.test(prompt);

    if (
      aggregate &&
      !/\b(?:number of|how many|total) (?:extracted )?tables\b/i.test(prompt)
    ) {
      delete tools.list_tables;
      delete tools.get_tables;
    }

    const agent = new ToolLoopAgent({
      model: this.llm.chatModel(),
      instructions: SYSTEM_PROMPT,
      tools,
      stopWhen: [stepCountIs(MAX_AGENT_STEPS), () => !!evidence.tableResult],

      // Reserve the final step for the answer.
      prepareStep: ({ stepNumber }) =>
        stepNumber === MAX_AGENT_STEPS - 1 ? { toolChoice: 'none' } : {},
    });

    try {
      const messages: ModelMessage[] = [
        ...history,
        { role: 'user', content: prompt },
      ];

      const abortSignal = AbortSignal.any([
        stream.signal,
        AbortSignal.timeout(45_000),
      ]);

      const result = await agent.stream({ messages, abortSignal });

      await forwardAgentEvents(result.fullStream, stream);

      abortSignal.throwIfAborted();

      const calls = (await result.steps).flatMap((step) => step.toolCalls);
      const listed = calls.at(-1)?.toolName === 'list_tables';
      const formatted =
        evidence.tableResult ?? (listed ? evidence.inventory : null);

      if (formatted) {
        stream.emit('status', 'Preparing answer');
        stream.emit('delta', formatted.answer);

        return formatted;
      }

      // The SDK returns only the final step's text, excluding tool preambles.
      const finishReason = await result.finishReason;
      const answer = (await result.text).trim();

      abortSignal.throwIfAborted();

      if (finishReason !== 'stop' || !answer) {
        throw new Error('Incomplete model response');
      }

      if (calls.length) {
        return await this.grounded.verify(
          prompt,
          answer,
          evidence,
          stream,
          abortSignal,
        );
      }

      return { answer, sourceFileIds: [] as string[] };
    } catch {
      throw new ServiceUnavailableException('Unable to generate an answer');
    }
  }
}
