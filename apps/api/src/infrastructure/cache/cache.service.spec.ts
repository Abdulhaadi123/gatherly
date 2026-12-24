import type { Redis } from 'ioredis';
import { describe, expect, it, vi } from 'vitest';
import { FakeRedis } from '../../dev/fake-redis.js';
import { CacheService } from './cache.service.js';

const cache = () => new CacheService(new FakeRedis() as unknown as Redis);

describe('CacheService.remember', () => {
  it('works an answer out once for everybody who asks at the same time, and keeps it', async () => {
    const kept = cache();
    const work = vi.fn(async () => {
      await new Promise((done) => setTimeout(done, 5));
      return ['a'];
    });
    const answers = await Promise.all(
      Array.from({ length: 50 }, () => kept.remember('key', 60, work)),
    );
    expect(answers).toEqual(Array.from({ length: 50 }, () => ['a']));
    await kept.remember('key', 60, work);
    expect(work).toHaveBeenCalledTimes(1);
  });

  it('asks again after a failure and after "nothing"', async () => {
    const kept = cache();
    const work = vi
      .fn<() => Promise<number | null>>()
      .mockRejectedValueOnce(new Error('no'))
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce(7);
    await expect(kept.remember('key', 60, work)).rejects.toThrow('no');
    expect(await kept.remember('key', 60, work)).toBeNull();
    expect(await kept.remember('key', 60, work)).toBe(7);
    expect(await kept.remember('key', 60, work)).toBe(7);
    expect(work).toHaveBeenCalledTimes(3);
  });

  it('goes on without Redis', async () => {
    const down = () => Promise.reject(new Error('ECONNREFUSED'));
    const kept = new CacheService({ get: down, set: down, mget: down } as unknown as Redis);
    vi.spyOn(kept['logger'], 'warn').mockImplementation(() => undefined);
    expect(await kept.remember('key', 60, () => Promise.resolve(1))).toBe(1);
    expect(await kept.getMany(['a', 'b'])).toEqual([null, null]);
    expect(await kept.existing(['a', 'b'])).toEqual(new Set());
  });
});
