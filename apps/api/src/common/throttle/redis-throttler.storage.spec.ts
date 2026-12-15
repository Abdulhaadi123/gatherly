import type { Redis } from 'ioredis';
import { RedisThrottlerStorage } from './redis-throttler.storage.js';

function storageWith(evalImpl: () => Promise<unknown>) {
  const evalMock = vi.fn(evalImpl);
  return { storage: new RedisThrottlerStorage({ eval: evalMock } as unknown as Redis), evalMock };
}

describe('RedisThrottlerStorage', () => {
  it('converts the Lua result and namespaces keys per throttler', async () => {
    const { storage, evalMock } = storageWith(async () => [3, 45_500, 0, 0]);
    const result = await storage.increment('1.2.3.4', 60_000, 100, 0, 'default');

    expect(result).toEqual({
      totalHits: 3,
      timeToExpire: 46,
      isBlocked: false,
      timeToBlockExpire: 0,
    });
    const args = evalMock.mock.calls[0] as unknown[];
    expect(args[2]).toBe('throttle:default:1.2.3.4');
    expect(args[3]).toBe('throttle:default:1.2.3.4:blocked');
  });

  it('reports a block with its remaining time', async () => {
    const { storage } = storageWith(async () => [101, 1_000, 1, 30_000]);
    const result = await storage.increment('k', 60_000, 100, 30_000, 'default');
    expect(result.isBlocked).toBe(true);
    expect(result.timeToBlockExpire).toBe(30);
  });

  it('fails open when Redis is down, so an outage never blocks every user', async () => {
    const { storage } = storageWith(async () => {
      throw new Error('ECONNREFUSED');
    });
    const result = await storage.increment('k', 60_000, 100, 0, 'default');
    expect(result.isBlocked).toBe(false);
    expect(result.totalHits).toBe(0);
  });
});
