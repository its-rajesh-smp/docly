import { z } from 'zod';

export function databaseUrl(config: Record<string, unknown> = process.env) {
  if (config.DATABASE_URL) return z.url().parse(config.DATABASE_URL);
  const url = new URL('postgresql://localhost/docly');
  url.hostname = z.string().default('localhost').parse(config.POSTGRES_HOST);
  url.port = String(
    z.coerce
      .number()
      .int()
      .min(1)
      .max(65535)
      .parse(config.POSTGRES_PORT ?? 5432),
  );
  url.username = z.string().default('docly').parse(config.POSTGRES_USER);
  url.password = z
    .string()
    .default('docly_local')
    .parse(config.POSTGRES_PASSWORD);
  url.pathname = z.string().default('docly').parse(config.POSTGRES_DB);
  return url.href;
}
