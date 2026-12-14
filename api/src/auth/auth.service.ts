import {
  ConflictException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { hash, compare } from 'bcrypt';
import { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../database/prisma.service.js';
import type { SignInDto, SignUpDto } from './auth.dto.js';

const publicFields = {
  id: true,
  name: true,
  email: true,
  createdAt: true,
  updatedAt: true,
} as const;

@Injectable()
export class AuthService {
  constructor(
    private readonly db: PrismaService,
    private readonly jwt: JwtService,
  ) {}

  /** Stores a bcrypt hash and returns only public profile fields. */
  async signUp({ name, email, password }: SignUpDto) {
    const digest = await hash(password, 12);
    try {
      return await this.db.user.create({
        data: { name, email, password: digest },
        select: publicFields,
      });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        throw new ConflictException('Email already registered');
      }
      throw error;
    }
  }

  /** Issues a one-hour access token after checking the password. */
  async signIn({ email, password }: SignInDto) {
    const user = await this.db.user.findUnique({
      where: { email },
      select: { id: true, password: true },
    });
    if (!user || !(await compare(password, user.password)))
      throw new UnauthorizedException('Invalid email or password');
    return {
      accessToken: await this.jwt.signAsync({ sub: user.id }),
      expiresIn: 3600,
    };
  }

  /** Loads the current profile without fetching the password hash. */
  async profile(id: string) {
    const user = await this.db.user.findUnique({
      where: { id },
      select: publicFields,
    });
    if (!user) throw new UnauthorizedException();
    return user;
  }
}
