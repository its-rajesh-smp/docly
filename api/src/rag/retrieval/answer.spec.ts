import { expect, it, vi } from 'vitest';
import type { PrismaService } from '../../database/prisma.service.js';
import type { S3Service } from '../../storage/s3.service.js';
import { buildDocumentSummary } from '../ingestion/document-summary.js';
import { generate } from '../ingestion/image-caption.js';
import type { Hit } from '../rag.types.js';
import { RetrieverService } from './retriever.service.js';

vi.mock('../ingestion/image-caption.js', () => ({ generate: vi.fn() }));

const retriever = new RetrieverService({} as PrismaService, {} as S3Service);
const hits: Hit[] = ['north', 'south'].map((fileId, position) => ({
  fileId,
  versionId: fileId + '-v1',
  name: fileId + '.txt',
  position,
  kind: 'text',
  metadata: {},
  content: position ? 'South: 10' : 'North: 20',
}));

it('stores a plain document summary', async () => {
  vi.mocked(generate).mockResolvedValueOnce(
    JSON.stringify([{ claim: 'North recorded 20.' }]),
  );
  expect(await buildDocumentSummary(hits)).toBe('North recorded 20.');
});

it('keeps only contributing files when several documents match', async () => {
  vi.mocked(generate)
    .mockResolvedValueOnce(JSON.stringify([{ claim: 'South recorded 10.' }]))
    .mockResolvedValueOnce('[2]');
  expect(
    await retriever['answerFromHits'](
      'user',
      'folder',
      'How much in South?',
      hits,
    ),
  ).toEqual({
    answer: 'South recorded 10.',
    sourceFileIds: ['south'],
  });
});

it('rejects unverified answers', async () => {
  vi.mocked(generate)
    .mockResolvedValueOnce(JSON.stringify([{ claim: 'South recorded 100.' }]))
    .mockResolvedValueOnce('[]');
  expect(
    await retriever['answerFromHits'](
      'user',
      'folder',
      'How much in South?',
      hits,
    ),
  ).toBeNull();
});
