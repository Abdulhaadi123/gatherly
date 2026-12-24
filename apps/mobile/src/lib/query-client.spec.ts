import { describe, expect, it } from 'vitest';
import { ApiError } from '@gatherly/api-client';
import { retryDelay, shouldRetry } from './query-client';

describe('shouldRetry', () => {
  it('never retries client errors', () => {
    expect(shouldRetry(0, new ApiError(404, 'not_found', 'x'))).toBe(false);
    expect(shouldRetry(0, new ApiError(429, 'rate_limited', 'x'))).toBe(false);
  });

  it('retries network and server errors twice, then gives up', () => {
    expect(shouldRetry(0, new ApiError(0, 'network_error', 'x'))).toBe(true);
    expect(shouldRetry(1, new ApiError(503, 'unavailable', 'x'))).toBe(true);
    expect(shouldRetry(2, new ApiError(503, 'unavailable', 'x'))).toBe(false);
  });

  it('waits longer for a server that says when to come back', () => {
    const busy = new ApiError(503, 'busy', 'x', undefined, undefined, 3);
    expect(shouldRetry(3, busy)).toBe(true);
    expect(shouldRetry(4, busy)).toBe(false);
  });

  it('retries unknown error types', () => {
    expect(shouldRetry(0, new Error('boom'))).toBe(true);
  });
});

describe('retryDelay', () => {
  it('waits as long as a busy server asks for, and never exactly that', () => {
    const busy = new ApiError(503, 'busy', 'x', undefined, undefined, 4);
    const waits = Array.from({ length: 50 }, () => retryDelay(0, busy));
    expect(Math.min(...waits)).toBeGreaterThanOrEqual(4000);
    expect(Math.max(...waits)).toBeLessThanOrEqual(6000);
    expect(new Set(waits).size).toBeGreaterThan(1);
  });

  it('waits longer each time otherwise', () => {
    expect(retryDelay(0, new Error('x'))).toBeLessThan(2000);
    expect(retryDelay(1, new Error('x'))).toBeGreaterThanOrEqual(2000);
  });
});
