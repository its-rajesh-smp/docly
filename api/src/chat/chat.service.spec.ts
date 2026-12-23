import { describe, expect, it, vi } from 'vitest';
import { NotFoundException } from '@nestjs/common';
import type { PrismaService } from '../database/prisma.service.js';
import type { RetrieverService } from '../rag/retrieval/retriever.service.js';
import { ChatDto } from './chat.dto.js';
import { ChatService } from './chat.service.js';

const threadId = '11111111-1111-4111-8111-111111111111';
const question = 'What changed?';

describe('Chat requests', () => {
  it('accepts new and existing threads', () => {
    expect(ChatDto.schema.safeParse({ question }).success).toBe(true);
    expect(ChatDto.schema.safeParse({ question, threadId }).success).toBe(true);
  });

  it('requires a thread for edits and regeneration', () => {
    expect(
      ChatDto.schema.safeParse({ question, editId: threadId }).success,
    ).toBe(false);
    expect(
      ChatDto.schema.safeParse({ question, regenerateId: threadId }).success,
    ).toBe(false);
  });

  it('rejects simultaneous edits and regeneration', () => {
    expect(
      ChatDto.schema.safeParse({
        question,
        threadId,
        editId: threadId,
        regenerateId: threadId,
      }).success,
    ).toBe(false);
  });

  it('rejects a missing thread before generating an answer', async () => {
    const db = {
      chatThread: { findFirst: vi.fn().mockResolvedValue(null) },
    };
    const retriever = {
      ask: vi.fn(),
    };
    const service = new ChatService(
      db as unknown as PrismaService,
      retriever as unknown as RetrieverService,
    );
    await expect(
      service.chat('user', 'folder', { question, threadId }, {}),
    ).rejects.toThrow(NotFoundException);
    expect(retriever.ask).not.toHaveBeenCalled();
  });
});
