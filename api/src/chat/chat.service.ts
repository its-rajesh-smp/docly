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
    const turn = await this.db.chatTurn.findFirst({
      where: { id: data.turnId, thread: threadScope(userId, folderId) },
      select: { question: true, answer: true },
    });
    if (!turn) throw new NotFoundException('Answer not found');
    await this.db.chatFeedback.upsert({
      where: { turnId: data.turnId },
      create: {
        folderId,
        ...turn,
        turnId: data.turnId,
        positive: data.positive,
        details: data.details,
      },
      update: { positive: data.positive, details: data.details },
    });
  }

  /** Generate outside the transaction and recheck both revisions before saving. */
  async chat(
    userId: string,
    folderId: string,
    body: ChatDto,
    options: Omit<ChatOptions, 'history'>,
  ) {
    const { threadId } = body;
    const snapshot = await this.retriever.checkFolder(userId, folderId);
    const { where, current, target, position, valid, history } =
      await this.loadContext(userId, folderId, body);

    const question = body.question;
    const inventory = new Set<string>();
    const reply = await this.retriever.ask(userId, folderId, question, {
      ...options,
      onInventory: (ids) => ids.forEach((id) => inventory.add(id)),
      history,
    });
    options.signal?.throwIfAborted();
    const sourceIds = new Set([
      ...reply.citations.map((c) => c.fileId),
      ...inventory,
    ]);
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
      const [folder] = await tx.$queryRaw<
        { fileRevision: number }[]
      >`SELECT "fileRevision" FROM folders WHERE id=${folderId}::uuid AND "userId"=${userId}::uuid FOR SHARE`;
      if (!folder || folder.fileRevision !== snapshot.fileRevision)
        throw new ConflictException('Files changed. Ask again.');
      let id = threadId;
      if (id) {
        const updated = await tx.chatThread.updateMany({
          where: { ...where, revision: current!.revision },
          data: { revision: { increment: 1 } },
        });
        if (!updated.count)
          throw new ConflictException('Chat changed during generation');
      } else {
        const name = Array.from(question.replace(/\s+/g, ' '))
          .slice(0, 70)
          .join('');
        id = (
          await tx.chatThread.create({ data: { folderId, name, revision: 1 } })
        ).id;
      }
      if (target)
        await tx.chatTurn.deleteMany({
          where: { threadId: id, position: { gte: position } },
        });
      options.signal?.throwIfAborted();
      const turn = await tx.chatTurn.create({
        data: {
          threadId: id,
          position,
          question,
          ...reply,
          sourceIds: [...sourceIds],
        },
      });
      return { ...turn, revision: (current?.revision ?? 0) + 1 };
    });
  }

  /** Resolve the revision and load only history preceding the edited or regenerated turn. */
  private async loadContext(userId: string, folderId: string, body: ChatDto) {
    const { threadId, regenerateId, editId } = body;
    const where = { id: threadId, ...threadScope(userId, folderId) };
    const current = threadId
      ? await this.db.chatThread.findFirst({
          where,
          select: { revision: true },
        })
      : null;
    if (threadId && !current) throw new NotFoundException('Chat not found');
    if (current && body.revision !== current.revision)
      throw new ConflictException('Chat has changed. Refresh and try again.');

    const target =
      threadId && (editId || regenerateId)
        ? await this.db.chatTurn.findFirst({
            where: { threadId, id: editId },
            orderBy: { position: 'desc' },
            select: { position: true, id: true },
          })
        : null;
    if (editId && !target) throw new NotFoundException('Message not found');
    if (regenerateId && target?.id !== regenerateId)
      throw new ConflictException('Only the latest message can be replaced.');

    const recent = threadId
      ? await this.db.chatTurn.findMany({
          where: {
            threadId,
            position: target ? { lt: target.position } : undefined,
          },
          select: {
            question: true,
            answer: true,
            position: true,
            outdated: true,
            sourceIds: true,
          },
          orderBy: { position: 'desc' },
          take: 6,
        })
      : [];
    const position = target?.position ?? (recent[0]?.position ?? 0) + 1;
    const valid = recent.filter((t) => !t.outdated);
    const history = valid.reverse().map(({ question, answer }) => ({
      question,
      answer: answer.slice(0, 6000),
    }));
    return { where, current, target, position, valid, history };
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
