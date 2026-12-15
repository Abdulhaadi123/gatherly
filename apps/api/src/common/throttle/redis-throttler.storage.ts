import { Logger } from '@nestjs/common';
import type { ThrottlerStorage } from '@nestjs/throttler';
import type { Redis } from 'ioredis';

/**
 * Atomic fixed-window counter shared by every API instance.
 * Returns { hits, windowPttlMs, blocked(0|1), blockPttlMs }.
 */
const SCRIPT = `
local hits = redis.call('INCR', KEYS[1])
if hits == 1 then redis.call('PEXPIRE', KEYS[1], ARGV[1]) end
local pttl = redis.call('PTTL', KEYS[1])
local blockedFor = redis.call('PTTL', KEYS[2])
if blockedFor > 0 then return {hits, pttl, 1, blockedFor} end
local blockMs = tonumber(ARGV[3])
if hits > tonumber(ARGV[2]) and blockMs > 0 then
  redis.call('SET', KEYS[2], '1', 'PX', blockMs)
  return {hits, pttl, 1, blockMs}
end
return {hits, pttl, 0, 0}
`;

/**
 * Rate-limit counters in Redis, so the limit holds across all instances.
 * If Redis is unreachable we fail OPEN (allow the request) and log: a Redis
 * outage must not take the whole API down.
 */
export class RedisThrottlerStorage implements ThrottlerStorage {
  private readonly logger = new Logger(RedisThrottlerStorage.name);

  constructor(private readonly redis: Redis) {}

  async increment(
    key: string,
    ttl: number,
    limit: number,
    blockDuration: number,
    throttlerName: string,
  ) {
    const hitsKey = `throttle:${throttlerName}:${key}`;
    const blockKey = `${hitsKey}:blocked`;
    try {
      const [hits, pttl, blocked, blockPttl] = (await this.redis.eval(
        SCRIPT,
        2,
        hitsKey,
        blockKey,
        String(ttl),
        String(limit),
        String(blockDuration),
      )) as [number, number, number, number];

      return {
        totalHits: hits,
        timeToExpire: Math.max(0, Math.ceil(pttl / 1000)),
        isBlocked: blocked === 1,
        timeToBlockExpire: Math.max(0, Math.ceil(blockPttl / 1000)),
      };
    } catch (err) {
      this.logger.warn(`Rate limit store unavailable, allowing request: ${String(err)}`);
      return { totalHits: 0, timeToExpire: 0, isBlocked: false, timeToBlockExpire: 0 };
    }
  }
}
