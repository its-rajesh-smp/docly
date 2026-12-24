import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../database/prisma.service.js';
import { RetrieverService } from '../rag/retrieval/retriever.service.js';

const summaryFields = {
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

  /**
   * Lists all threads in a folder.
   * @param userId
   * @param folderId
   * @returns
   */
  async list(userId: string, folderId: string) {
    await this.retriever.checkFolder(userId, folderId);
    return this.db.chatThread.findMany({
      where: {
        userId,
        folderId,
      },
      select: summaryFields,
      orderBy: [{ updatedAt: 'desc' }, { id: 'desc' }],
    });
  }

  /**
   * Creates a new thread.
   * @param userId
   * @param folderId
   * @param title
   * @returns
   */
  async create(userId: string, folderId: string, title: string) {
    await this.retriever.checkFolder(userId, folderId);
    return this.db.chatThread.create({
      data: { userId, folderId, title },
      select: summaryFields,
    });
  }

  /**
   * Renames a thread.
   * @param userId
   * @param folderId
   * @param id
   * @param title
   */
  async rename(userId: string, folderId: string, id: string, title: string) {
    const result = await this.db.chatThread.updateMany({
      where: { id, userId, folderId },
      data: { title },
    });
    if (!result.count) throw new NotFoundException('Chat not found');
  }

  /**
   * Removes a thread and all its messages.
   * @param userId
   * @param folderId
   * @param id
   */
  async remove(userId: string, folderId: string, id: string) {
    const result = await this.db.chatThread.deleteMany({
      where: { id, userId, folderId },
    });
    if (!result.count) throw new NotFoundException('Chat not found');
  }
}
