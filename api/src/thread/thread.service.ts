import { threadScope } from './thread-scope.js';
import { publicAnswer } from '../rag/answer/public-answer.js';
import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../database/prisma.service.js';
import { RetrieverService } from '../rag/retrieval/retriever.service.js';

const summary = {
  id: true,
  name: true,
  revision: true,
  updatedAt: true,
} as const;
@Injectable()
export class ThreadService {
  constructor(
    private readonly db: PrismaService,
    private readonly retriever: RetrieverService,
  ) {}

  async list(userId: string, folderId: string) {
    await this.retriever.checkFolder(userId, folderId);
    return this.db.chatThread.findMany({
      where: threadScope(userId, folderId),
      select: summary,
      orderBy: [{ updatedAt: 'desc' }, { id: 'desc' }],
    });
  }

  async create(userId: string, folderId: string, name: string) {
    await this.retriever.checkFolder(userId, folderId);
    return this.db.chatThread.create({
      data: { folderId, name },
      select: summary,
    });
  }

  async read(userId: string, folderId: string, id: string) {
    const thread = await this.db.chatThread.findFirst({
      where: { id, ...threadScope(userId, folderId) },
      select: {
        ...summary,
        turns: {
          orderBy: { position: 'asc' },
          select: {
            id: true,
            question: true,
            answer: true,
            citations: true,
            outdated: true,
            feedback: { select: { positive: true } },
          },
        },
      },
    });
    if (!thread) throw new NotFoundException('Chat not found');
    return {
      ...thread,
      turns: thread.turns.map(({ feedback, ...turn }) => ({
        ...turn,
        answer: publicAnswer(turn.answer),
        rating: feedback?.positive,
      })),
    };
  }

  async rename(userId: string, folderId: string, id: string, name: string) {
    const result = await this.db.chatThread.updateMany({
      where: { id, ...threadScope(userId, folderId) },
      data: { name },
    });
    if (!result.count) throw new NotFoundException('Chat not found');
  }

  async remove(userId: string, folderId: string, id: string) {
    const result = await this.db.chatThread.deleteMany({
      where: { id, ...threadScope(userId, folderId) },
    });
    if (!result.count) throw new NotFoundException('Chat not found');
  }
}
