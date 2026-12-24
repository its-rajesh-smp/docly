import { z } from 'zod';
import { envSchema } from '../env.js';

/**
 * Validates the supplied database URL or builds one from PostgreSQL settings.
 * @param config Environment variables used to configure the application.
 */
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

/**
 * Validates application settings and fills in defaults before startup.
 * @param config Environment variables used to configure the application.
 */
export const validateEnv = (config: Record<string, unknown>) =>
  envSchema.parse({
    ...config,
    DATABASE_URL: config.DATABASE_URL ?? databaseUrl(config),
  });
