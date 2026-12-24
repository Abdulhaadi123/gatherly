import { Inject, Injectable, Logger } from '@nestjs/common';
import type { Redis } from 'ioredis';
import { REDIS } from '../redis/redis.module.js';

const MANY_KEYS = 1000;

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
  private readonly working = new Map<string, Promise<unknown>>();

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

  /** Many values in as few round trips as possible, in the order of the keys. */
  async getMany<T>(keys: string[]): Promise<Array<T | null>> {
    const found: Array<T | null> = [];
    try {
      for (let at = 0; at < keys.length; at += MANY_KEYS) {
        const values = await this.redis.mget(...keys.slice(at, at + MANY_KEYS));
        for (const raw of values) found.push(raw === null ? null : (JSON.parse(raw) as T));
      }
      return found;
    } catch (error) {
      this.degraded('getMany', keys[0]!, error);
      return keys.map(() => null);
    }
  }

  /** The same value under many keys. The client sends what is asked in one go as one parcel. */
  async setMany(keys: string[], value: unknown, ttlSeconds: number): Promise<void> {
    const raw = JSON.stringify(value);
    try {
      for (let at = 0; at < keys.length; at += MANY_KEYS)
        await Promise.all(
          keys.slice(at, at + MANY_KEYS).map((key) => this.redis.set(key, raw, 'EX', ttlSeconds)),
        );
    } catch (error) {
      this.degraded('setMany', keys[0]!, error);
    }
  }

  /** Which of many keys are set. */
  async existing(keys: string[]): Promise<Set<string>> {
    const values = await this.getMany(keys);
    return new Set(keys.filter((_, index) => values[index] !== null));
  }

  /**
   * The kept answer, or `work`'s, which is then kept (unless it is null). However many ask while it is being worked out,
   * this server does it once: when a popular answer runs out, a thousand people ask in the same second.
   */
  async remember<T>(key: string, ttlSeconds: number, work: () => Promise<T>): Promise<T> {
    const underway = this.working.get(key);
    if (underway) return underway as Promise<T>;
    const answer = (async () => {
      const kept = await this.getJson<T>(key);
      if (kept !== null) return kept;
      const fresh = await work();
      // Not to the second: what was kept together would also run out together.
      const seconds = Math.ceil(ttlSeconds * (0.9 + Math.random() / 5));
      if (fresh !== null) await this.setJson(key, fresh, seconds);
      return fresh;
    })().finally(() => this.working.delete(key));
    this.working.set(key, answer);
    return answer;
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

  /** Adds 1; the time starts with the first use. Returns null when Redis is down. */
  async increment(key: string, ttlSeconds: number): Promise<number | null> {
    try {
      // The expiry is set before counting: a crash in between leaves a 0 that goes away by itself,
      // never a count (and a locked-out person) that stays for good.
      await this.redis.set(key, '0', 'EX', ttlSeconds, 'NX');
      return await this.redis.incr(key);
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
