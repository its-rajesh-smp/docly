import {
  streamText,
  type LanguageModel,
  type TextStreamPart,
  type ToolSet,
} from 'ai';
import { ServiceUnavailableException } from '@nestjs/common';
import { presentation, FINAL_ANSWER_PROMPT } from './agent.prompts.js';
import { conflictsWithQuarter } from '../answer/grounded-answer.js';
import { publicAnswer, answerStream } from '../answer/public-answer.js';
import type { Result } from '../rag.types.js';
import type { Session } from './session.js';

type Message = { role: 'user' | 'assistant'; content: string };

/** Pass verified evidence through unchanged, otherwise synthesize a final reply without tools. */
export async function streamResponse<T extends { id: number }>(
  { question, options, documents, state, status, finished }: Session<T>,
  model: LanguageModel,
  start: (
    messages: Message[],
  ) => Promise<AsyncIterable<TextStreamPart<ToolSet>>>,
): Promise<Result<T>> {
  const messages = (options.history ?? []).flatMap((turn) => [
    { role: 'user' as const, content: turn.question },
    { role: 'assistant' as const, content: publicAnswer(turn.answer) },
  ]);
  let answer = '';
  const output = answerStream((value) => {
    answer += value;
    options.emit?.('delta', value);
  });
  try {
    const stream = await start([
      ...messages,
      { role: 'user', content: question },
    ]);
    const results: unknown[] = [];
    for await (const part of stream) {
      if (part.type === 'tool-result') results.push(part.output);
      // Invalid calls are returned to the model for correction within the step budget.
      if (
        part.type === 'tool-error' &&
        part.error instanceof Error &&
        part.error.name === 'AI_InvalidToolInputError'
      ) {
        console.warn('Invalid tool input', part.toolName);
        continue;
      }
      if (
        part.type === 'error' ||
        part.type === 'tool-error' ||
        part.type === 'abort'
      )
        throw new Error('Chat interrupted');
      if (part.type === 'finish-step') output.flush();
      if (part.type === 'start-step') answer = '';
      if (part.type === 'text-delta') {
        output.write(part.text);
      }
    }
    output.flush();

    // Keep verified claims and original table rows intact through SSE.
    if (
      (state.tableRequested || (documents?.verified && state.searchSteps)) &&
      state.result
    ) {
      status('Preparing answer');
      const text = publicAnswer(state.result.answer);
      options.emit?.('delta', text);
      return { ...state.result, answer: text };
    }

    // A separate request without tool declarations prevents Gemini from
    // attempting another search when the retrieval budget is exhausted.
    if (finished() || (!answer.trim() && results.length)) {
      answer = '';
      status('Preparing answer');
      const final = streamText({
        model,
        maxRetries: 0,
        abortSignal: options.signal,
        system:
          presentation +
          ' ' +
          FINAL_ANSWER_PROMPT +
          (state.emptyFolder
            ? ' The folder is empty. Explicitly state that the requested file could not be found.'
            : state.locked && !state.result
              ? ' Documents were available and searched. The specific facts could not be verified. Never say the file was missing or unavailable.'
              : ''),
        prompt: JSON.stringify({
          question,
          conversation: messages,
          searches: [...state.attempts],
          results,
        }),
      });
      for await (const part of final.fullStream) {
        if (part.type === 'error' || part.type === 'abort')
          throw new Error('Final answer interrupted');
        if (part.type === 'text-delta') {
          output.write(part.text);
        }
      }
    }
  } catch {
    throw new ServiceUnavailableException('Folder chat failed.');
  }
  output.flush();

  return validateAnswer(
    answer.trim(),
    question,
    state.originalSearch,
    state.result,
  );
}

/** Fall back to the grounded answer if synthesis changes the quarter or drops citations. */
export function validateAnswer<T extends { id: number }>(
  answer: string,
  question: string,
  originalSearch: string,
  result: Result<T> | null,
): Result<T> {
  const citations = result?.citations ?? [];
  const ids = new Set(
    Array.from(answer.matchAll(/\[(\d+)\]/g), (m) => Number(m[1])),
  );
  if (
    !answer ||
    (result && conflictsWithQuarter(question + ' ' + originalSearch, answer)) ||
    ids.size !== citations.length ||
    citations.some((c) => !ids.has(c.id))
  ) {
    // Retain the already validated AI answer if rewriting lost its references.
    if (result) return { ...result, answer: publicAnswer(result.answer) };
    throw new ServiceUnavailableException('Invalid assistant response.');
  }
  return { answer, citations };
}
