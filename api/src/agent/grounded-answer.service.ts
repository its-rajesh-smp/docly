import { Injectable } from '@nestjs/common';
import { Output, streamText } from 'ai';
import { z } from 'zod';
import { LlmService } from '../llm/llm.service.js';
import type { AgentStream } from './agent.service.js';
import type { Evidence, EvidenceItem } from './evidence.js';
import { VERIFY_PROMPT } from './agent.prompts.js';
import {
  calculationAnswer,
  conflictsWithQuarter,
  publicAnswer,
} from './utils/agent.util.js';

const reference = z.object({
  source: z.number().int(),
  rowNumber: z.number().int().nullable(),
  quote: z.string(),
});

const paragraph = z.object({
  text: z.string(),
  references: z.array(reference),
});

@Injectable()
export class GroundedAnswerService {
  constructor(private readonly llm: LlmService) {}

  /**
   * Stream only complete paragraphs whose citations resolve to this turn.
   * Keep unverified drafts out of both the browser and conversation history.
   * @param question Original user request.
   * @param draft Agent response to check against retrieved evidence.
   * @param evidence Request-scoped results and exact calculations.
   * @param stream Progress and answer channel.
   * @param signal Shared timeout and client cancellation.
   * @throws If generation is interrupted.
   */
  async verify(
    question: string,
    draft: string,
    evidence: Evidence,
    stream: AgentStream,
    signal: AbortSignal,
  ) {
    stream.emit('status', 'Verifying sources');

    const sources = evidence.items.map(({ fileId: _id, ...item }, index) => ({
      ...item,
      source: index + 1,
    }));
    const result = streamText({
      model: this.llm.chatModel(),
      system: VERIFY_PROMPT,
      prompt: JSON.stringify({
        question,
        draft,
        sources,
        calculations: evidence.calculations,
      }),
      output: Output.array({ element: paragraph }),
      abortSignal: signal,
    });

    const sourceFileIds = new Set<string>();
    let answer = '';
    let missing = false;

    for await (const part of result.elementStream) {
      signal.throwIfAborted();

      const citations = part.references.map((ref) =>
        this.citation(evidence.items[ref.source - 1], ref),
      );
      const valid = citations.filter((item) => item !== null);

      if (
        !part.text.trim() ||
        !valid.length ||
        valid.length !== citations.length ||
        conflictsWithQuarter(question, part.text)
      ) {
        missing = true;
        continue;
      }

      const calculation = evidence.calculations.at(-1);
      const refs = new Set(part.references.map((ref) => ref.source));

      if (
        calculation &&
        (!refs.has(calculation.left.source) ||
          !refs.has(calculation.right.source))
      ) {
        missing = true;
        continue;
      }

      if (calculation && answer) continue;

      for (const { fileId } of valid) {
        if (fileId) sourceFileIds.add(fileId);
      }

      const text = calculation ? calculationAnswer(calculation) : part.text;
      const delta = (answer ? '\n\n' : '') + publicAnswer(text);

      answer += delta;
      stream.emit('delta', delta);
    }

    signal.throwIfAborted();

    if ((await result.finishReason) !== 'stop') {
      throw new Error('Verification interrupted');
    }

    if (missing || !answer) {
      const notice = answer
        ? '\n\nI could only verify part of your question.'
        : 'I could not verify this from the available files.';

      answer += notice;
      stream.emit('delta', notice);
    }

    return { answer, sourceFileIds: [...sourceFileIds] };
  }

  /**
   * Keep references internal and reject quotes from another row or source.
   * @param item Retrieved source at the proposed reference number.
   * @param ref Quote and optional row selected by the verifier.
   */
  private citation(
    item: EvidenceItem | undefined,
    ref: z.infer<typeof reference>,
  ) {
    if (!item?.fileName || !ref.quote.trim()) return null;

    const row = item.rows?.find((entry) => entry.rowNumber === ref.rowNumber);

    if (ref.rowNumber !== null && !row) return null;

    const source = JSON.stringify(row ?? item);
    const quote = JSON.stringify(ref.quote.trim()).slice(1, -1);

    if (!source.includes(quote)) return null;

    return { fileId: item.fileId };
  }
}
