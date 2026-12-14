import { z } from 'zod';

export function databaseUrl() {
  if (process.env.DATABASE_URL) return z.url().parse(process.env.DATABASE_URL);
  const url = new URL('postgresql://localhost/docly');
  url.hostname = process.env.POSTGRES_HOST ?? 'localhost';
  url.port = String(
    z.coerce
      .number()
      .int()
      .min(1)
      .max(65535)
      .parse(process.env.POSTGRES_PORT ?? 5432),
  );
  url.username = process.env.POSTGRES_USER ?? 'docly';
  url.password = process.env.POSTGRES_PASSWORD ?? 'docly_local';
  url.pathname = process.env.POSTGRES_DB ?? 'docly';
  return url.href;
}
