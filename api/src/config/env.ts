import { z } from 'zod';
import { databaseUrl } from './database-url.js';

const envSchema = z.object({
  // SERVER
  PORT: z.coerce.number().int().min(0).max(65535).default(3000),

  // JWT
  JWT_SECRET: z.string().trim().min(32),
  BCRYPT_SALT_ROUNDS: z.coerce.number().int().min(4).max(31).default(12),
  ACCESS_TOKEN_EXPIRATION: z.coerce.number().int().min(1).default(3600),

  // DATBASE
  DATABASE_URL: z.url(),

  // AWS
  AWS_BUCKET_NAME: z.string().optional(),
  AWS_REGION: z.string().optional(),
});

export type Env = z.infer<typeof envSchema>;

export const validateEnv = (config: Record<string, unknown>) =>
  envSchema.parse({
    ...config,
    DATABASE_URL: config.DATABASE_URL ?? databaseUrl(config),
  });
