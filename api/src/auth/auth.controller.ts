import {
  Body,
  Controller,
  Get,
  HttpCode,
  Post,
  UseGuards,
} from '@nestjs/common';
import { AuthService } from './auth.service.js';
import { SignInDto, SignUpDto } from './auth.dto.js';
import { CurrentUserId, JwtGuard } from './jwt.guard.js';

@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  /** Reports API availability to Docker Compose. */
  @Get('health')
  health() {
    return { ok: true };
  }

  /** Registers an account with an optional display name. */
  @Post('sign-up')
  signUp(@Body() dto: SignUpDto) {
    return this.auth.signUp(dto);
  }

  /** Exchanges an email and password for a bearer token. */
  @Post('sign-in')
  @HttpCode(200)
  signIn(@Body() dto: SignInDto) {
    return this.auth.signIn(dto);
  }

  /** Returns the authenticated user's profile. */
  @Get('me')
  @UseGuards(JwtGuard)
  me(@CurrentUserId() id: string) {
    return this.auth.profile(id);
  }
}
