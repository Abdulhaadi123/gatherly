import { Injectable, Logger, type OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaPg } from '@prisma/adapter-pg';
import pg from 'pg';
import type { Env } from '../../config/env.schema.js';
import { PrismaClient } from '../../generated/prisma/client.js';
import { statementNames } from './statement-names.js';
import { MetricsRegistry } from '../metrics/registry.js';

/**
 * One PrismaClient per process, sharing a bounded connection pool.
 * Connections open lazily on the first query, so booting (and generating the
 * OpenAPI file) never needs a running database.
 */
@Injectable()
export class PrismaService extends PrismaClient implements OnModuleDestroy {
  private readonly logger = new Logger(PrismaService.name);
  private readonly pool: pg.Pool;

  constructor(config: ConfigService<Env, true>, metrics: MetricsRegistry) {
    // A transaction waits for a connection as long as any other query does. Prisma's own 2 seconds
    // would turn a rush for tickets into errors instead of a short queue.
    const maxWait = config.get('DATABASE_WAIT_MS', { infer: true });
    const pool = new pg.Pool({
      connectionString: config.get('DATABASE_URL', { infer: true }),
      max: config.get('DATABASE_POOL_MAX', { infer: true }),
      idleTimeoutMillis: 30_000,
      connectionTimeoutMillis: maxWait,
      statement_timeout: config.get('DATABASE_STATEMENT_TIMEOUT_MS', { infer: true }),
      // A transaction whose server died half way must not keep its locks.
      idle_in_transaction_session_timeout: 30_000,
      application_name: config.get('APP_NAME', { infer: true }),
    });
    super({
      adapter: new PrismaPg(
        pool,
        config.get('DATABASE_NAMED_STATEMENTS', { infer: true })
          ? { statementNameGenerator: statementNames() }
          : {},
      ),
      transactionOptions: { maxWait },
    });
    this.pool = pool;
    // A connection that breaks while idle is replaced by the pool; without a listener it would end the process.
    pool.on('error', (error) => this.logger.warn(`Idle connection lost: ${error.message}`));
    metrics.gauge('db_pool_connections', 'Open connections', () => pool.totalCount);
    metrics.gauge('db_pool_idle', 'Open connections nobody uses', () => pool.idleCount);
    metrics.gauge(
      'db_pool_waiting',
      'Queries waiting for a connection. Above zero for long: the pool is too small',
      () => pool.waitingCount,
    );
  }

  async onModuleDestroy(): Promise<void> {
    await this.$disconnect();
    // The pool is ours, so Prisma leaves closing it to us.
    await this.pool.end();
  }
}
