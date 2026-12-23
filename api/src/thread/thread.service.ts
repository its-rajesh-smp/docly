import { threadScope } from './thread-scope.js';
import { messageFields, publicMessage } from './message.js';
import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../database/prisma.service.js';
import { RetrieverService } from '../rag/retrieval/retriever.service.js';

const summary = {
  id: true,
  title: true,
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

  async create(userId: string, folderId: string, title: string) {
    await this.retriever.checkFolder(userId, folderId);
    return this.db.chatThread.create({
      data: { userId, folderId, title },
      select: summary,
    });
  }

  async read(userId: string, folderId: string, id: string) {
    const thread = await this.db.chatThread.findFirst({
      where: { id, ...threadScope(userId, folderId) },
      select: {
        ...summary,
        messages: {
          orderBy: { orderIndex: 'asc' },
          select: {
            ...messageFields,
            feedback: { select: { isPositive: true } },
          },
        },
      },
    });
    if (!thread) throw new NotFoundException('Chat not found');
    return { ...thread, messages: thread.messages.map(publicMessage) };
  }

  async rename(userId: string, folderId: string, id: string, title: string) {
    const result = await this.db.chatThread.updateMany({
      where: { id, ...threadScope(userId, folderId) },
      data: { title },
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
