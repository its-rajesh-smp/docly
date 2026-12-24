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
   * Signs up a new user and returns the public profile fields.
   * @param signUpDto
   * @returns
   */
  async signUp({ name, email, password }: SignUpDto) {
    if (await this.repository.emailExists(email)) {
      throw new ConflictException('Email already exists');
    }

    const digest = await hash(password, this.config.get('BCRYPT_SALT_ROUNDS'));

    return this.repository.createUser(email, digest, name);
  }

  /**
   * Signs in a user and returns an access token and expiration time.
   * @param signInDto
   * @returns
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
   * Returns the public profile fields for the user with the given ID.
   * @param id
   * @returns
   */
  async profile(id: string) {
    const user = await this.repository.findProfile(id);

    if (!user) throw new UnauthorizedException();

    return user;
  }
}
