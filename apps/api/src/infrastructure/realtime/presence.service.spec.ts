import type { Redis } from 'ioredis';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FakeRedis } from '../../dev/fake-redis.js';
import { CacheService } from '../cache/cache.service.js';
import type { PrismaService } from '../prisma/prisma.service.js';
import { PresenceService } from './presence.service.js';

const MINUTE = 60_000;

describe('PresenceService', () => {
  const updateMany = vi.fn();
  let presence: PresenceService;

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2030-01-01T10:00:00Z') });
    updateMany.mockReset().mockResolvedValue({ count: 1 });
    presence = new PresenceService(
      { user: { updateMany } } as unknown as PrismaService,
      new CacheService(new FakeRedis() as unknown as Redis),
    );
  });
  afterEach(() => vi.useRealTimers());

  const pass = (ms: number) => vi.setSystemTime(Date.now() + ms);

  it('knows who was here a moment ago', async () => {
    await presence.seen(['a', 'b']);
    pass(MINUTE);
    await presence.seen(['b']);
    expect(await presence.hereWithin(2 * MINUTE, ['a', 'b', 'c'])).toEqual(new Set(['a', 'b']));
    expect(await presence.hereWithin(MINUTE / 2, ['a', 'b', 'c'])).toEqual(new Set(['b']));
  });

  it('writes a person down once in a quarter of an hour, however often the phone calls', async () => {
    for (let beat = 0; beat < 20; beat += 1) {
      await presence.seen(['a']);
      pass(MINUTE / 2);
    }
    expect(updateMany).toHaveBeenCalledTimes(1);
    pass(6 * MINUTE);
    await presence.seen(['a']);
    expect(updateMany).toHaveBeenCalledTimes(2);
  });

  it('tries again at the next call when the database was away', async () => {
    updateMany.mockRejectedValueOnce(new Error('gone'));
    await presence.seen(['a']);
    await presence.seen(['a']);
    await presence.seen(['a']);
    expect(updateMany).toHaveBeenCalledTimes(2);
  });
});
