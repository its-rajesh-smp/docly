import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from './prisma.service.js';
import { FileService } from '../file/file.service.js';
import { FolderService } from '../folder/folder.service.js';
import { ChatService } from '../chat/chat.service.js';
import { ThreadService } from '../thread/thread.service.js';
import { RetrieverService } from '../rag/retrieval/retriever.service.js';
import type { S3Service } from '../storage/s3.service.js';
import type { RagService } from '../rag/rag.service.js';
import {
  renderTables,
  tableCatalog,
} from '../rag/ingestion/document-tables.js';

vi.mock('../rag/ingestion/embeddings.js', () => ({
  embed: async () => [{ embedding: JSON.stringify(Array(768).fill(1)) }],
}));

// Exercise real PostgreSQL constraints, raw SQL and Prisma transactions on a migrated test DB.
describe.skipIf(!process.env.TEST_DATABASE_URL)('Docly persistence', () => {
  const userId = randomUUID();
  const folderId = randomUUID();
  const scope = { userId, folderId };
  let db: PrismaService;
  const removeObject = vi.fn();
  const removeArtifacts = vi.fn();
  const storage = {
    key: (_: string, folder: string, id: string) => folder + '/' + id,
    upload: vi.fn(),
    confirm: vi.fn(),
    remove: removeObject,
  } as unknown as S3Service;
  const rag = {
    remove: removeArtifacts,
    process: async () => ({
      summary: 'Salary',
      rows: [
        {
          position: 0,
          kind: 'table',
          content: 'Salary',
          metadata: { pageNumber: 1, columns: ['Salary'], rowCount: 2 },
          embedding: JSON.stringify(Array(768).fill(1)),
        },
      ],
      tables: [{ position: 0, data: [{ Salary: '15' }, { Salary: '20' }] }],
    }),
  } as unknown as RagService;
  beforeAll(async () => {
    db = new PrismaService(
      new ConfigService({ DATABASE_URL: process.env.TEST_DATABASE_URL }),
    );
    await db.user.create({
      data: {
        id: userId,
        email: userId + '@example.test',
        password: 'fixture',
      },
    });
    await db.folder.create({ data: { id: folderId, userId, name: 'Test' } });
  });
  afterAll(async () => {
    await db.file.deleteMany({ where: scope });
    await db.user.deleteMany({ where: { id: userId } });
    await db.$disconnect();
  });

  it('enforces ownership on the composite foreign key', async () => {
    await expect(
      db.chatThread.create({
        data: { folderId, userId: randomUUID(), title: 'Invalid' },
      }),
    ).rejects.toMatchObject({ code: 'P2003' });
  });

  it('keeps human IDs on regeneration, truncates edits and cascades feedback', async () => {
    const retrieval = new RetrieverService(db, storage);
    const ask = vi
      .spyOn(retrieval, 'ask')
      .mockResolvedValue({ answer: 'reply', sourceFileIds: [] });
    const chat = new ChatService(db, retrieval);
    const threads = new ThreadService(db, retrieval);
    const first = await chat.chat(userId, folderId, { question: 'one' }, {});
    const {
      threadId,
      messages: [human, ai],
    } = first;
    expect(first.messages.map((m) => [m.orderIndex, m.role])).toEqual([
      [1, 'HUMAN'],
      [2, 'AI'],
    ]);
    await expect(
      chat.feedback(userId, folderId, {
        messageId: human.id,
        isPositive: true,
      }),
    ).rejects.toThrow('Answer not found');
    await chat.feedback(userId, folderId, {
      messageId: ai.id,
      isPositive: false,
    });
    expect(
      (await threads.read(userId, folderId, threadId)).messages[1].rating,
    ).toBe(false);
    const retry = await chat.chat(
      userId,
      folderId,
      { threadId, regenerateId: ai.id, question: 'ignored' },
      {},
    );
    expect(retry.messages[0].id).toBe(human.id);
    expect(retry.messages[1].id).not.toBe(ai.id);
    expect(await db.chatFeedback.count({ where: { messageId: ai.id } })).toBe(
      0,
    );
    await chat.chat(userId, folderId, { threadId, question: 'two' }, {});
    expect(ask.mock.lastCall?.[3]?.history).toEqual([
      { question: 'one', answer: 'reply' },
    ]);
    await chat.chat(
      userId,
      folderId,
      { threadId, question: 'edited', editId: human.id },
      {},
    );
    expect(
      (await threads.read(userId, folderId, threadId)).messages.map(
        (m) => m.body,
      ),
    ).toEqual(['edited', 'reply']);
  });

  it('indexes active versions, invalidates prior replies and preserves exchanges on deletion', async () => {
    const files = new FileService(db, storage, rag, new FolderService(db));
    const upload = async () =>
      (
        await files.upload(userId, folderId, {
          name: 'pay.csv',
          contentType: 'text/csv',
          size: 10,
        })
      ).file;
    const v1 = await upload();
    await files.complete(userId, v1.versionId);
    const retrieval = new RetrieverService(db, storage);
    const summary = await retrieval['summarizeDocument'](
      userId,
      folderId,
      v1.name,
    );
    expect(summary?.sourceFileIds[0]).toBe(v1.id);
    const ask = vi.spyOn(retrieval, 'ask').mockResolvedValue(summary!);
    const chat = new ChatService(db, retrieval);
    const { threadId } = await chat.chat(
      userId,
      folderId,
      { question: 'salary' },
      {},
    );
    const v2 = await upload();
    const v3 = await upload();
    expect(v3.id).toBe(v1.id);
    expect(v2.id).toBe(v1.id);
    expect(v3.versionId).not.toBe(v1.versionId);
    await files.complete(userId, v3.versionId);
    await files.complete(userId, v2.versionId);
    expect((await files.list(userId, folderId))[0]).toMatchObject({
      id: v3.id,
      versionId: v3.versionId,
      versions: [{ versionId: v2.versionId }, { versionId: v1.versionId }],
    });
    expect(
      await db.chatMessage.count({ where: { threadId, isOutdated: true } }),
    ).toBe(1);
    expect(
      await db.chatMessage.findFirst({ where: { threadId, role: 'AI' } }),
    ).toMatchObject({ sourceFileIds: [v1.id] });
    ask.mockResolvedValue({ answer: 'unrelated', sourceFileIds: [] });
    await chat.chat(userId, folderId, { threadId, question: 'hello' }, {});
    expect(ask.mock.lastCall?.[3]?.history).toEqual([]);
    const catalog = await tableCatalog(db, userId, folderId, v1.name);
    expect(catalog?.id).toBe(v3.id);
    const result = await renderTables(
      db,
      catalog!,
      true,
      {},
      { operation: 'sum', column: 'Salary', tableNumber: 1 },
    );
    expect(result?.answer).toContain('| 35 | 2 | 2 |');
    const hits = await retrieval['rankedHits'](userId, folderId, 'Salary', {
      fileIds: [],
    });
    expect(hits[0].versionId).toBe(v3.versionId);
    expect(result?.sourceFileIds).toEqual([v1.id]);
    expect(hits.map((h) => h.fileId)).toEqual([v3.id]);
    expect(
      (await retrieval['pageHits'](userId, folderId, [v3.id], 1))[0].content,
    ).toContain('Salary');
    await files.remove(userId, v3.id);
    expect(await db.file.count({ where: scope })).toBe(0);
    expect(
      await db.documentTableRow.count({
        where: { embeddingId: catalog!.tables[0].embeddingId },
      }),
    ).toBe(0);
    const remaining = await new ThreadService(db, retrieval).read(
      userId,
      folderId,
      threadId,
    );
    expect(remaining.messages.map((m) => m.body)).toEqual([
      'salary',
      'Salary',
      'hello',
      'unrelated',
    ]);
  });

  it('deletes every upload and preserves source IDs on outdated replies', async () => {
    const files = new FileService(db, storage, rag, new FolderService(db));
    const upload = async (name: string, replaceId?: string) =>
      (
        await files.upload(userId, folderId, {
          name,
          replaceId,
          contentType: 'text/csv',
          size: 10,
        })
      ).file;
    const first = await upload('first.csv');
    await files.complete(userId, first.versionId);
    const other = await upload('other.csv');
    await files.complete(userId, other.versionId);
    const replacement = await upload('replacement.csv', first.id);
    await files.complete(userId, replacement.versionId);
    await files.rename(userId, first.id, 'renamed.csv');
    const pending = await upload('renamed.csv');
    expect(pending.id).toBe(first.id);
    expect(replacement.id).toBe(first.id);
    const listed = await files.list(userId, folderId);
    expect(listed).toHaveLength(2);
    expect(listed.find((f) => f.id === first.id)).toMatchObject({
      name: 'renamed.csv',
      versionId: replacement.versionId,
      versions: [
        { versionId: pending.versionId },
        { versionId: first.versionId },
      ],
    });
    const retrieval = new RetrieverService(db, storage);
    const ask = vi.spyOn(retrieval, 'ask').mockResolvedValue({
      answer: 'Comparison',
      sourceFileIds: [first.id, other.id],
    });
    const chat = new ChatService(db, retrieval);
    const { threadId, messages } = await chat.chat(
      userId,
      folderId,
      { question: 'Compare' },
      {},
    );
    const messageId = messages[1].id;
    await chat.feedback(userId, folderId, {
      messageId,
      isPositive: true,
      feedback: 'Helpful',
    });
    await expect(files.remove(userId, first.versionId)).rejects.toThrow(
      'File not found',
    );
    await expect(files.remove(randomUUID(), first.id)).rejects.toThrow(
      'File not found',
    );
    await files.remove(userId, first.id);
    for (const { versionId } of [first, replacement, pending]) {
      const key = storage.key(userId, folderId, versionId);
      expect(removeObject).toHaveBeenCalledWith(key);
      expect(removeArtifacts).toHaveBeenCalledWith(key);
    }
    expect(await db.fileVersion.count({ where: { fileId: first.id } })).toBe(0);
    expect(
      await db.documentEmbedding.count({
        where: { fileVersionId: replacement.versionId },
      }),
    ).toBe(0);
    expect(
      await db.chatMessage.findUniqueOrThrow({
        where: { id: messageId },
        include: { feedback: true },
      }),
    ).toMatchObject({
      body: 'Comparison',
      isOutdated: true,
      sourceFileIds: [first.id, other.id],
      feedback: { isPositive: true, feedback: 'Helpful' },
    });
    ask.mockResolvedValue({ answer: 'Next', sourceFileIds: [] });
    await chat.chat(
      userId,
      folderId,
      { threadId, question: 'Another question' },
      {},
    );
    expect(ask.mock.lastCall?.[3]?.history).toEqual([]);
    await files.remove(userId, other.id);
    expect(
      await db.chatMessage.findUnique({ where: { id: messageId } }),
    ).toMatchObject({
      sourceFileIds: [first.id, other.id],
      isOutdated: true,
    });
    expect(await db.chatMessage.count({ where: { threadId } })).toBe(4);
  });
});
