import { expect, it, vi } from 'vitest';
import { NotFoundException } from '@nestjs/common';
import type { PrismaService } from '../database/prisma.service.js';
import type { RetrieverService } from '../rag/retrieval/retriever.service.js';
import { ThreadService } from './thread.service.js';

it('limits renames to the owner and folder and reports a missing thread', async () => {
  const updateMany = vi.fn().mockResolvedValue({ count: 0 });
  const db = { chatThread: { updateMany } };
  const service = new ThreadService(
    db as unknown as PrismaService,
    {} as RetrieverService,
  );
  await expect(
    service.rename('user', 'folder', 'thread', 'Name'),
  ).rejects.toThrow(NotFoundException);
  expect(updateMany).toHaveBeenCalledWith({
    where: { id: 'thread', folderId: 'folder', folder: { userId: 'user' } },
    data: { name: 'Name' },
  });
});
