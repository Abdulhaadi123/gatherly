import { describe, expect, it } from 'vitest';
import { ApiError } from '@gatherly/api-client';
import { shouldRetry } from './query-client';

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

  it('retries unknown error types', () => {
    expect(shouldRetry(0, new Error('boom'))).toBe(true);
  });
});
