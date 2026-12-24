import { expect, it, vi } from 'vitest';
import type { PrismaService } from '../database/prisma.service.js';
import { AuthRepository } from './auth.repository.js';

it('selects the password only for credential checks', async () => {
  const user = { create: vi.fn(), findUnique: vi.fn() };
  const repository = new AuthRepository({ user } as unknown as PrismaService);
  await repository.createUser('user@example.com', 'digest');
  await repository.findProfile('user');
  await repository.findCredentials('user@example.com');

  const profile = user.findUnique.mock.calls[0][0].select;
  expect(profile).not.toHaveProperty('password');
  expect(user.create.mock.calls[0][0].select).toEqual(profile);
  expect(user.findUnique.mock.calls[1][0].select).toEqual({
    id: true,
    password: true,
  });
});
