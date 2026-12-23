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
import { Env } from '../config/env.js';
import { ConfigService } from '@nestjs/config';

const publicFields = {
  id: true,
  name: true,
  email: true,
  createdAt: true,
  updatedAt: true,
} as const satisfies Prisma.UserSelect;

@Injectable()
export class AuthService {
  constructor(
    private readonly db: PrismaService,
    private readonly jwt: JwtService,
    private readonly config: ConfigService<Env, true>,
  ) {}

  /**
   * Signs up a new user and returns the public profile fields.
   * @param signUpDto
   * @returns
   */
  async signUp({ name, email, password }: SignUpDto) {
    const existingUser = await this.db.user.findUnique({
      where: { email },
      select: { id: true },
    });

    if (existingUser) {
      throw new ConflictException('Email already exists');
    }

    const digest = await hash(password, this.config.get('BCRYPT_SALT_ROUNDS'));

    return await this.db.user.create({
      data: { name, email, password: digest },
      select: publicFields,
    });
  }

  /**
   * Signs in a user and returns an access token and expiration time.
   * @param signInDto
   * @returns
   */
  async signIn({ email, password }: SignInDto) {
    const user = await this.db.user.findUnique({
      where: { email },
      select: { id: true, password: true },
    });

    const isPasswordValid = user
      ? await compare(password, user.password)
      : false;

    if (!user || !isPasswordValid) {
      throw new UnauthorizedException('Invalid email or password');
    }

    const accessToken = await this.jwt.signAsync({ sub: user.id });

    return {
      accessToken,
      expiresIn: this.config.get('ACCESS_TOKEN_EXPIRATION'),
    };
  }

  /**
   * Returns the public profile fields for the user with the given ID.
   * @param id
   * @returns
   */
  async profile(id: string) {
    const user = await this.db.user.findUnique({
      where: { id },
      select: publicFields,
    });

    if (!user) throw new UnauthorizedException();

    return user;
  }
}
