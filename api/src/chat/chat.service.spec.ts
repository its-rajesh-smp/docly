import { describe, expect, it, vi } from 'vitest';
import { ConflictException } from '@nestjs/common';
import type { PrismaService } from '../database/prisma.service.js';
import type { RetrieverService } from '../rag/retrieval/retriever.service.js';
import { ChatDto } from './chat.dto.js';
import { ChatService } from './chat.service.js';

const threadId = '11111111-1111-4111-8111-111111111111';
const question = 'What changed?';

describe('Chat requests', () => {
  it('requires a revision only for an existing thread', () => {
    expect(ChatDto.schema.safeParse({ question }).success).toBe(true);
    expect(ChatDto.schema.safeParse({ question, revision: 1 }).success).toBe(
      false,
    );
    expect(ChatDto.schema.safeParse({ question, threadId }).success).toBe(
      false,
    );
    expect(
      ChatDto.schema.safeParse({ question, threadId, revision: 0 }).success,
    ).toBe(true);
  });

  it('rejects simultaneous edits and regeneration', () => {
    expect(
      ChatDto.schema.safeParse({
        question,
        threadId,
        revision: 1,
        editId: threadId,
        regenerateId: threadId,
      }).success,
    ).toBe(false);
  });

  it('rejects a stale revision before generating an answer', async () => {
    const db = {
      chatThread: { findFirst: vi.fn().mockResolvedValue({ revision: 2 }) },
    };
    const retriever = {
      checkFolder: vi.fn().mockResolvedValue({ fileRevision: 1 }),
      ask: vi.fn(),
    };
    const service = new ChatService(
      db as unknown as PrismaService,
      retriever as unknown as RetrieverService,
    );
    await expect(
      service.chat('user', 'folder', { question, threadId, revision: 1 }, {}),
    ).rejects.toThrow(ConflictException);
    expect(retriever.ask).not.toHaveBeenCalled();
  });
});
