import {
  ConflictException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { hash, compare } from 'bcrypt';
import { AuthRepository } from './auth.repository.js';
import type { SignInDto, SignUpDto } from './auth.dto.js';
import { Env } from '../config/env.js';
import { ConfigService } from '@nestjs/config';

@Injectable()
export class AuthService {
  constructor(
    private readonly repository: AuthRepository,
    private readonly jwt: JwtService,
    private readonly config: ConfigService<Env, true>,
  ) {}

  /**
   * Rejects duplicate emails, hashes the password and returns the new public profile.
   * @param dto Email, password and optional display name.
   * @throws ConflictException if the email address is already registered.
   */
  async signUp({ name, email, password }: SignUpDto) {
    if (await this.repository.emailExists(email)) {
      throw new ConflictException('Email already exists');
    }

    const digest = await hash(password, this.config.get('BCRYPT_SALT_ROUNDS'));

    return this.repository.createUser(email, digest, name);
  }

  /**
   * Verifies credentials and returns a bearer token with its lifetime in seconds.
   * @param dto Email and password supplied for sign-in.
   * @throws UnauthorizedException if the credentials are invalid.
   */
  async signIn({ email, password }: SignInDto) {
    const user = await this.repository.findCredentials(email);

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
   * Returns the signed-in user's public profile or rejects a missing account.
   * @param id ID of the account to look up.
   * @throws UnauthorizedException if the account no longer exists.
   */
  async profile(id: string) {
    const user = await this.repository.findProfile(id);

    if (!user) throw new UnauthorizedException();

    return user;
  }
}
