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

  /**
   * Checks whether an account already uses the email address.
   * @param email Email address associated with the account.
   */
  async emailExists(email: string) {
    const user = await this.db.user.findUnique({
      where: { email },
      select: { id: true },
    });
    return user !== null;
  }

  /**
   * Stores the password hash and returns only public profile fields.
   * @param email Email address associated with the account.
   * @param passwordHash Password hash to store for the account.
   * @param name Optional display name.
   */
  createUser(email: string, passwordHash: string, name?: string) {
    return this.db.user.create({
      data: { name, email, password: passwordHash },
      select: publicFields,
    });
  }

  /**
   * Finds the account ID and password hash needed for sign-in, or returns null.
   * @param email Email address associated with the account.
   */
  findCredentials(email: string) {
    return this.db.user.findUnique({
      where: { email },
      select: { id: true, password: true },
    });
  }

  /**
   * Returns public profile fields for the given user ID, or null if missing.
   * @param id ID of the account to look up.
   */
  findProfile(id: string) {
    return this.db.user.findUnique({
      where: { id },
      select: publicFields,
    });
  }
}
