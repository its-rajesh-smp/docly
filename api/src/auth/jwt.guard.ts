import {
  type CanActivate,
  createParamDecorator,
  type ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { z } from 'zod';
import { extractBearerToken, getRequest } from './utils/auth.util.js';

const payloadSchema = z.object({ sub: z.uuid() });

/**
 * Injects the signed-in user's ID. Use only on routes protected by JwtGuard.
 */
export const CurrentUserId = createParamDecorator(
  (_data: unknown, context: ExecutionContext) => getRequest(context).userId,
);

@Injectable()
export class JwtGuard implements CanActivate {
  constructor(private readonly jwt: JwtService) {}

  /**
   * Verifies the bearer token and attaches its user ID to the request.
   * @param context Execution context for the current HTTP request.
   * @throws UnauthorizedException if the token is missing or invalid.
   */
  async canActivate(context: ExecutionContext) {
    const request = getRequest(context);
    const token = extractBearerToken(request.headers.authorization);

    if (!token) throw new UnauthorizedException();

    request.userId = await this.verifyToken(token);
    return true;
  }

  /**
   * Returns the verified subject UUID or throws UnauthorizedException.
   * @param token Bearer token extracted from the request.
   * @throws UnauthorizedException if the token or its subject is invalid.
   */
  private async verifyToken(token: string) {
    try {
      const payload = await this.jwt.verifyAsync(token);
      return payloadSchema.parse(payload).sub;
    } catch {
      throw new UnauthorizedException();
    }
  }
}
