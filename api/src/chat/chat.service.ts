import { messageFields, publicMessage } from '../thread/message.js';
import { PROVENANCE_PROMPT } from './chat.prompts.js';
import { threadScope } from '../thread/thread-scope.js';
import type { ChatDto, FeedbackDto } from './chat.dto.js';
import { generate } from '../rag/ingestion/image-caption.js';

import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../database/prisma.service.js';
import { RetrieverService } from '../rag/retrieval/retriever.service.js';
import type { ChatOptions } from '../rag/rag.types.js';

@Injectable()
export class ChatService {
  constructor(
    private readonly db: PrismaService,
    private readonly retriever: RetrieverService,
  ) {}

  async feedback(userId: string, folderId: string, data: FeedbackDto) {
    const { messageId, isPositive, feedback } = data;
    const message = await this.db.chatMessage.findFirst({
      where: { id: messageId, userId, folderId, role: 'AI' },
      select: { id: true },
    });
    if (!message) throw new NotFoundException('Answer not found');
    const rating = { isPositive, feedback: feedback || null };
    await this.db.chatFeedback.upsert({
      where: { messageId },
      create: { messageId, ...rating },
      update: rating,
    });
  }

  /** Generate the answer before saving the exchange in one transaction. */
  async chat(
    userId: string,
    folderId: string,
    body: ChatDto,
    options: Omit<ChatOptions, 'history'>,
  ) {
    const { threadId } = body;
    const { orderIndex, valid, history, question } = await this.loadContext(
      userId,
      folderId,
      body,
    );

    const inventory = new Set<string>();
    const reply = await this.retriever.ask(userId, folderId, question, {
      ...options,
      onInventory: (ids) => ids.forEach((id) => inventory.add(id)),
      history,
    });
    options.signal?.throwIfAborted();
    const sourceIds = new Set([...reply.sourceFileIds, ...inventory]);
    if (!sourceIds.size && valid.some((t) => t.sourceIds.length)) {
      const dependencies = await this.historySources(
        valid,
        history,
        question,
        reply.answer,
      );
      for (const id of dependencies) sourceIds.add(id);
    }

    return this.db.$transaction(async (tx) => {
      let id = threadId;
      if (id) {
        // Keep recently used threads at the top of the chat list.
        await tx.chatThread.update({
          where: { id, userId, folderId },
          data: { updatedAt: new Date() },
        });
      } else {
        const title = Array.from(question.replace(/\s+/g, ' '))
          .slice(0, 70)
          .join('');
        id = (
          await tx.chatThread.create({
            data: { userId, folderId, title },
          })
        ).id;
      }
      const scope = { threadId: id, userId, folderId };
      // Edits truncate the suffix. Regeneration keeps the original human message.
      if (body.editId || body.regenerateId) {
        await tx.chatMessage.deleteMany({
          where: {
            ...scope,
            orderIndex: {
              gte: body.regenerateId ? orderIndex + 1 : orderIndex,
            },
          },
        });
      }
      options.signal?.throwIfAborted();
      const human = body.regenerateId
        ? await tx.chatMessage.findUniqueOrThrow({
            where: { threadId_orderIndex: { threadId: id, orderIndex } },
            select: messageFields,
          })
        : await tx.chatMessage.create({
            data: { ...scope, role: 'HUMAN', body: question, orderIndex },
            select: messageFields,
          });
      const ai = await tx.chatMessage.create({
        data: {
          ...scope,
          role: 'AI',
          body: reply.answer,
          orderIndex: orderIndex + 1,
          sourceFileIds: [...sourceIds],
        },
        select: messageFields,
      });
      return {
        threadId: id,
        messages: [publicMessage(human), publicMessage(ai)],
      };
    });
  }

  /** Load only history preceding the edited or regenerated exchange. */
  private async loadContext(userId: string, folderId: string, body: ChatDto) {
    const { threadId, regenerateId, editId } = body;
    if (threadId) {
      const thread = await this.db.chatThread.findFirst({
        where: { id: threadId, ...threadScope(userId, folderId) },
        select: { id: true },
      });
      if (!thread) throw new NotFoundException('Chat not found');
    }

    const scope = { userId, folderId, threadId };
    const edit = editId
      ? await this.db.chatMessage.findFirst({
          where: { ...scope, id: editId, role: 'HUMAN' },
          select: { orderIndex: true },
        })
      : null;
    if (editId && !edit) throw new NotFoundException('Message not found');

    // Fetch six exchanges plus the reply being regenerated, newest first.
    const recent = threadId
      ? await this.db.chatMessage.findMany({
          where: {
            ...scope,
            orderIndex: edit ? { lt: edit.orderIndex } : undefined,
          },
          orderBy: { orderIndex: 'desc' },
          take: regenerateId ? 14 : 12,
          select: {
            id: true,
            role: true,
            body: true,
            orderIndex: true,
            isOutdated: true,
            sourceFileIds: true,
          },
        })
      : [];
    let orderIndex = edit?.orderIndex ?? (recent[0]?.orderIndex ?? 0) + 1;
    let question = body.question;
    if (regenerateId) {
      const [ai, human] = recent.splice(0, 2);
      if (
        ai?.id !== regenerateId ||
        ai.role !== 'AI' ||
        human?.role !== 'HUMAN' ||
        human.orderIndex + 1 !== ai.orderIndex
      )
        throw new ConflictException(
          'Only the latest reply can be regenerated.',
        );
      orderIndex = human.orderIndex;
      question = human.body;
    }
    const valid = [];
    for (let i = 0; i < recent.length; i += 2) {
      const ai = recent[i];
      const human = recent[i + 1];
      if (
        ai.role !== 'AI' ||
        human?.role !== 'HUMAN' ||
        ai.orderIndex !== human.orderIndex + 1
      )
        throw new ConflictException('Incomplete conversation history');
      if (!ai.isOutdated)
        valid.unshift({
          question: human.body,
          answer: ai.body.slice(0, 6000),
          sourceIds: ai.sourceFileIds,
        });
    }
    const history = valid.map(({ question, answer }) => ({ question, answer }));
    return { orderIndex, valid, history, question };
  }

  /** Retain all prior sources when classification fails or returns invalid indices. */
  private async historySources(
    valid: { sourceIds: string[] }[],
    history: ChatOptions['history'],
    question: string,
    answer: string,
  ) {
    let dependencies = valid;
    try {
      const verdict = await generate(
        [{ text: JSON.stringify({ history, question, answer }) }],
        'Conversation provenance',
        PROVENANCE_PROMPT,
      );
      const indices: unknown = JSON.parse(verdict);
      if (
        Array.isArray(indices) &&
        indices.every((i) => Number.isInteger(i) && i >= 0 && i < valid.length)
      )
        dependencies = indices.map((i) => valid[i]);
    } catch {
      /* Keep dependencies on inconclusive classification. */
    }
    return dependencies.flatMap((turn) => turn.sourceIds);
  }
}
