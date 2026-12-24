import type { Env } from '../config/env.js';
import { ConfigService } from '@nestjs/config';
import { Injectable, OnModuleInit, OnModuleDestroy } from '@nestjs/common';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../generated/prisma/client.js';

@Injectable()
export class PrismaService
  extends PrismaClient
  implements OnModuleInit, OnModuleDestroy
{
  constructor(config: ConfigService<Env, true>) {
    super({
      adapter: new PrismaPg({
        connectionString: config.get('DATABASE_URL', { infer: true }),
      }),
    });
  }

  /**
   * Opens the database connection during module initialization.
   */
  async onModuleInit() {
    await this.$connect();
  }

  /**
   * Closes the database connection during module shutdown.
   */
  async onModuleDestroy() {
    await this.$disconnect();
  }
}
