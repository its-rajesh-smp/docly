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

  /**
   * Registers an account with an optional display name.
   * @param dto Email, password and optional display name.
   */
  @Post('sign-up')
  signUp(@Body() dto: SignUpDto) {
    return this.auth.signUp(dto);
  }

  /**
   * Exchanges an email and password for a bearer token.
   * @param dto Email and password supplied for sign-in.
   */
  @Post('sign-in')
  @HttpCode(200)
  signIn(@Body() dto: SignInDto) {
    return this.auth.signIn(dto);
  }

  /**
   * Returns the authenticated user's profile.
   * @param id ID of the account to look up.
   */
  @Get('me')
  @UseGuards(JwtGuard)
  me(@CurrentUserId() id: string) {
    return this.auth.profile(id);
  }
}
