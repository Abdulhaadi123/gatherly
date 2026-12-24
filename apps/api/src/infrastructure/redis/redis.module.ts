import { Global, Inject, Injectable, Module, type OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Redis } from 'ioredis';
import type { Env } from '../../config/env.schema.js';

/** Inject with `@Inject(REDIS) private readonly redis: Redis`. */
export const REDIS = Symbol('REDIS');

@Injectable()
class RedisLifecycle implements OnModuleDestroy {
  constructor(@Inject(REDIS) private readonly redis: Redis) {}

  async onModuleDestroy(): Promise<void> {
    // quit() flushes pending commands; fall back to disconnect() if never connected.
    if (this.redis.status === 'ready') await this.redis.quit();
    else this.redis.disconnect();
  }
}

@Global()
@Module({
  providers: [
    {
      provide: REDIS,
      inject: [ConfigService],
      useFactory: (config: ConfigService<Env, true>) =>
        new Redis(config.get('REDIS_URL', { infer: true }), {
          // Connect on first use, so boot and OpenAPI export need no Redis.
          lazyConnect: true,
          // Fail a command fast instead of hanging a request while Redis is down.
          maxRetriesPerRequest: 2,
          connectTimeout: 5_000,
          // What many requests ask in the same moment travels as one parcel.
          enableAutoPipelining: true,
          retryStrategy: (attempt) => Math.min(attempt * 200, 2_000),
        }),
    },
    RedisLifecycle,
  ],
  exports: [REDIS],
})
export class RedisModule {}
