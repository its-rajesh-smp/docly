import type { ExecutionContext } from '@nestjs/common';

interface Request {
  headers: { authorization?: string };
  userId: string;
}

/**
 * Returns the HTTP request shared by the guard and the current user decorator.
 * @param context Execution context for the current HTTP request.
 */
export const getRequest = (context: ExecutionContext) =>
  context.switchToHttp().getRequest<Request>();

/**
 * Returns the token from an "Authorization: Bearer <token>" header.
 * @param header Authorization header from the request.
 */
export function extractBearerToken(header = '') {
  const [scheme, token, ...rest] = header.split(' ');

  if (scheme.toLowerCase() !== 'bearer' || rest.length > 0) return undefined;

  return token || undefined;
}
