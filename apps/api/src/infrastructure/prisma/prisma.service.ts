import { Injectable, type OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaPg } from '@prisma/adapter-pg';
import type { Env } from '../../config/env.schema.js';
import { PrismaClient } from '../../generated/prisma/client.js';

/**
 * One PrismaClient per process, sharing a bounded connection pool.
 * Connections open lazily on the first query, so booting (and generating the
 * OpenAPI file) never needs a running database.
 */
@Injectable()
export class PrismaService extends PrismaClient implements OnModuleDestroy {
  constructor(config: ConfigService<Env, true>) {
    super({
      adapter: new PrismaPg({
        connectionString: config.get('DATABASE_URL', { infer: true }),
        max: config.get('DATABASE_POOL_MAX', { infer: true }),
        idleTimeoutMillis: 30_000,
        connectionTimeoutMillis: 5_000,
      }),
      // A transaction waits for a connection as long as any other query does. Prisma's own 2 seconds
      // would turn a rush for tickets into errors instead of a short queue.
      transactionOptions: { maxWait: 5_000 },
    });
  }

  async onModuleDestroy(): Promise<void> {
    await this.$disconnect();
  }
}
