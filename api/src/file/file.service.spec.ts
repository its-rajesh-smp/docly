import { ConflictException, NotFoundException } from '@nestjs/common';
import { expect, it, vi } from 'vitest';
import type { PrismaService } from '../database/prisma.service.js';
import { FolderRepository } from '../folder/folder.repository.js';
import { FolderService } from '../folder/folder.service.js';
import type { S3Repository } from '../storage/s3.repository.js';
import { S3Service } from '../storage/s3.service.js';
import { FileRepository } from './file.repository.js';
import { FileService } from './file.service.js';

const upload = {
  name: 'report.csv',
  size: 10,
  contentType: 'text/csv',
} as const;

function setup() {
  const version = {
    ...upload,
    id: 'version',
    fileId: 'file',
    file: { name: upload.name },
    version: 2,
    uploadedAt: null,
    s3Key: 'key',
  };
  const tx = {
    file: { findFirst: vi.fn(), create: vi.fn() },
    fileVersion: {
      findFirst: vi.fn(),
      create: vi.fn().mockResolvedValue(version),
      update: vi.fn().mockResolvedValue(version),
    },
  };
  const folder = { findUnique: vi.fn().mockResolvedValue({ id: 'folder' }) };
  const db = {
    folder,
    fileVersion: { findUnique: vi.fn().mockResolvedValue(version) },
    $transaction: (work: (client: typeof tx) => Promise<unknown>) => work(tx),
  } as unknown as PrismaService;
  const storage = {
    isConfigured: () => true,
    signUpload: vi.fn().mockResolvedValue('signed'),
    metadata: vi.fn().mockResolvedValue(upload),
  };
  const service = new FileService(
    new FileRepository(db),
    new S3Service(storage as unknown as S3Repository),
    new FolderService(new FolderRepository(db)),
  );
  return { service, folder, storage, tx };
}

it('checks folder ownership before signing an upload', async () => {
  const { service, folder, storage } = setup();
  folder.findUnique.mockResolvedValue(null);
  await expect(service.upload('user', 'folder', upload)).rejects.toThrow(
    NotFoundException,
  );
  expect(folder.findUnique).toHaveBeenCalledWith({
    where: { id: 'folder', userId: 'user' },
    select: { id: true },
  });
  expect(storage.signUpload).not.toHaveBeenCalled();
});

it('reserves the next version for a matching file in the same transaction', async () => {
  const { service, tx } = setup();
  tx.file.findFirst.mockResolvedValue({
    id: 'file',
    versions: [{ version: 1 }],
  });
  const result = await service.upload('user', 'folder', upload);
  expect(tx.file.findFirst.mock.calls[0][0].where).toEqual({
    userId: 'user',
    folderId: 'folder',
    name: { equals: upload.name, mode: 'insensitive' },
  });
  expect(tx.fileVersion.create.mock.calls[0][0].data).toMatchObject({
    fileId: 'file',
    version: 2,
  });
  expect(tx.file.create).not.toHaveBeenCalled();
  expect(result.file).toMatchObject({ id: 'file', versionId: 'version' });
  expect(result.file).not.toHaveProperty('s3Key');
});

it('rejects an invalid replacement without creating a new file', async () => {
  const { service, tx } = setup();
  tx.file.findFirst.mockResolvedValue(null);
  await expect(
    service.upload('user', 'folder', { ...upload, replaceId: 'other' }),
  ).rejects.toThrow(ConflictException);
  expect(tx.file.create).not.toHaveBeenCalled();
  expect(tx.fileVersion.create).not.toHaveBeenCalled();
});

it('rejects an S3 metadata mismatch before changing the active version', async () => {
  const { service, tx, storage } = setup();
  storage.metadata.mockResolvedValue({ ...upload, size: 11 });
  await expect(service.complete('user', 'version')).rejects.toThrow(
    ConflictException,
  );
  expect(tx.fileVersion.update).not.toHaveBeenCalled();
});

it.each([1, 3])(
  'keeps the newest version active when version %i is current',
  async (current) => {
    const { service, tx } = setup();
    tx.fileVersion.findFirst.mockResolvedValue({
      id: 'active',
      version: current,
    });
    await service.complete('user', 'version');
    const writes = tx.fileVersion.update.mock.calls.map(([query]) => [
      query.where.id,
      query.data.isActive,
    ]);
    expect(writes).toEqual(
      current === 1
        ? [
            ['active', false],
            ['version', true],
          ]
        : [['version', false]],
    );
  },
);
