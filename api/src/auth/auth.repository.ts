import { Injectable } from '@nestjs/common';
import { PrismaService } from '../database/prisma.service.js';
import type { Prisma } from '../generated/prisma/client.js';

const publicFields = {
  id: true,
  name: true,
  email: true,
  createdAt: true,
  updatedAt: true,
} as const satisfies Prisma.UserSelect;

@Injectable()
export class AuthRepository {
  constructor(private readonly db: PrismaService) {}

  async emailExists(email: string) {
    const user = await this.db.user.findUnique({
      where: { email },
      select: { id: true },
    });
    return user !== null;
  }

  createUser(email: string, passwordHash: string, name?: string) {
    return this.db.user.create({
      data: { name, email, password: passwordHash },
      select: publicFields,
    });
  }

  findCredentials(email: string) {
    return this.db.user.findUnique({
      where: { email },
      select: { id: true, password: true },
    });
  }

  findProfile(id: string) {
    return this.db.user.findUnique({
      where: { id },
      select: publicFields,
    });
  }
}
