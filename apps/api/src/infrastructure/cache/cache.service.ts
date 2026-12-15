import { Inject, Injectable, Logger } from '@nestjs/common';
import type { Redis } from 'ioredis';
import { REDIS } from '../redis/redis.module.js';

/**
 * Small Redis helper for short-lived data: status cache, cooldowns, counters, revocation marks.
 *
 * Degrades instead of failing: when Redis is unreachable reads return "nothing cached" and
 * writes are skipped (and logged), so the database stays the source of truth and the API
 * keeps working. Callers that need a strict answer (rate limits) choose their own fallback.
 */
@Injectable()
export class CacheService {
  private readonly logger = new Logger(CacheService.name);

  constructor(@Inject(REDIS) private readonly redis: Redis) {}

  async getJson<T>(key: string): Promise<T | null> {
    try {
      const raw = await this.redis.get(key);
      return raw === null ? null : (JSON.parse(raw) as T);
    } catch (error) {
      this.degraded('get', key, error);
      return null;
    }
  }

  async setJson(key: string, value: unknown, ttlSeconds: number): Promise<void> {
    try {
      await this.redis.set(key, JSON.stringify(value), 'EX', ttlSeconds);
    } catch (error) {
      this.degraded('set', key, error);
    }
  }

  async del(...keys: string[]): Promise<void> {
    try {
      if (keys.length > 0) await this.redis.del(...keys);
    } catch (error) {
      this.degraded('del', keys.join(','), error);
    }
  }

  async exists(key: string): Promise<boolean> {
    try {
      return (await this.redis.exists(key)) === 1;
    } catch (error) {
      this.degraded('exists', key, error);
      return false;
    }
  }

  /** Marks `key` for `ttlSeconds`. Returns true if it was NOT already set (first caller wins). */
  async claim(key: string, ttlSeconds: number): Promise<boolean> {
    try {
      return (await this.redis.set(key, '1', 'EX', ttlSeconds, 'NX')) === 'OK';
    } catch (error) {
      this.degraded('claim', key, error);
      return true; // fail open: a cooldown must not block users when Redis is down
    }
  }

  /** Atomically adds 1 and (on first use) starts the expiry. Returns null when Redis is down. */
  async increment(key: string, ttlSeconds: number): Promise<number | null> {
    try {
      const count = await this.redis.incr(key);
      if (count === 1) await this.redis.expire(key, ttlSeconds);
      return count;
    } catch (error) {
      this.degraded('increment', key, error);
      return null;
    }
  }

  async getCount(key: string): Promise<number> {
    try {
      return Number((await this.redis.get(key)) ?? 0);
    } catch (error) {
      this.degraded('count', key, error);
      return 0;
    }
  }

  private degraded(operation: string, key: string, error: unknown): void {
    this.logger.warn(`Cache ${operation} failed for ${key.split(':')[0]}: ${String(error)}`);
  }
}
