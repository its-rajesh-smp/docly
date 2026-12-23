import { geminiApiKey } from '../../config/env.js';
import { instruction, presentation } from './agent.prompts.js';
import type { ChatOptions, Result } from '../rag.types.js';
import type { Documents, Search } from './agent.types.js';
import { explicitSum } from './explicit-sum.js';
import { createSession } from './session.js';
import { createTools } from './tools.js';
import { streamResponse } from './response.js';
import { ToolLoopAgent, stepCountIs } from 'ai';
import { ServiceUnavailableException } from '@nestjs/common';
import { createGoogleGenerativeAI } from '@ai-sdk/google';

/** Coordinate document tools and stream only the public answer to the client. */
export async function runAgent<T extends { id: number }>(
  question: string,
  search: Search<T>,
  options: ChatOptions = {},
  documents?: Documents<T>,
): Promise<Result<T>> {
  const apiKey = geminiApiKey();
  if (!apiKey)
    throw new ServiceUnavailableException('Gemini is not configured');
  const google = createGoogleGenerativeAI({ apiKey });

  const session = createSession(question, search, options, documents);
  session.status('Thinking');
  const sum = await explicitSum(session);
  if (sum) {
    session.status('Preparing answer');
    options.emit?.('delta', sum.answer);
    return sum;
  }
  const model = google('gemini-3.5-flash-lite');
  const agent = new ToolLoopAgent({
    model,
    instructions: instruction + '\n' + presentation,
    maxRetries: 0,
    stopWhen: [stepCountIs(5), session.finished],
    prepareStep: ({ stepNumber }) => {
      if (!stepNumber || !session.state.searchSteps) return {};
      return {
        toolChoice: {
          type: 'tool' as const,
          toolName: 'search_folder' as const,
        },
      };
    },
    tools: createTools(session),
  });

  return streamResponse(session, model, async (messages) => {
    const stream = await agent.stream({
      messages,
      abortSignal: options.signal,
    });
    return stream.fullStream;
  });
}
