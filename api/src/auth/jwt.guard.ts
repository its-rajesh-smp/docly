import {
  type CanActivate,
  createParamDecorator,
  type ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { z } from 'zod';

interface Request {
  headers: { authorization?: string };
  userId: string;
}

const payloadSchema = z.object({ sub: z.uuid() });

const getRequest = (context: ExecutionContext) =>
  context.switchToHttp().getRequest<Request>();

/** Returns the token from an "Authorization: Bearer <token>" header. */
function extractBearerToken(header = '') {
  const [scheme, token, ...rest] = header.split(' ');

  if (scheme.toLowerCase() !== 'bearer' || rest.length > 0) return undefined;

  return token || undefined;
}

/** Injects the signed-in user's ID. Use only on routes protected by JwtGuard. */
export const CurrentUserId = createParamDecorator(
  (_data: unknown, context: ExecutionContext) => getRequest(context).userId,
);

@Injectable()
export class JwtGuard implements CanActivate {
  constructor(private readonly jwt: JwtService) {}

  async canActivate(context: ExecutionContext) {
    const request = getRequest(context);
    const token = extractBearerToken(request.headers.authorization);

    if (!token) throw new UnauthorizedException();

    request.userId = await this.verifyToken(token);
    return true;
  }

  private async verifyToken(token: string) {
    try {
      const payload = await this.jwt.verifyAsync(token);
      return payloadSchema.parse(payload).sub;
    } catch {
      throw new UnauthorizedException();
    }
  }
}
