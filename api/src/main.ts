import type { Env } from './config/env.js';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module.js';

/**
 * Starts the Nest application on the configured port.
 */
async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  await app.listen(
    app
      .get<ConfigService<Env, true>>(ConfigService)
      .get('PORT', { infer: true }),
  );
}
await bootstrap();
