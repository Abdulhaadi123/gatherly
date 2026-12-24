import { EventEmitter } from 'node:events';
import type { Request, Response } from 'express';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MetricsRegistry } from '../../infrastructure/metrics/registry.js';
import { shedLoad } from './shed-load.js';

const log = { warn: vi.fn() };
beforeEach(() => void vi.useFakeTimers({ toFake: ['setInterval', 'performance'] }));
afterEach(() => void vi.useRealTimers());

function visit(guard: ReturnType<typeof shedLoad>, url = '/v1/posts') {
  const headers: Record<string, unknown> = {};
  let status = 0;
  const res = Object.assign(new EventEmitter(), {
    headersSent: false,
    setHeader: (name: string, value: unknown) => (headers[name] = value),
    status: (code: number) => ((status = code), res),
    json: () => res,
  });
  const next = vi.fn();
  guard({ url } as Request, res as unknown as Response, next);
  return { let: next.mock.calls.length > 0, status, headers, done: () => res.emit('close') };
}

describe('shedLoad', () => {
  it('turns people away while the server is full, and lets them in when somebody leaves', () => {
    const guard = shedLoad(2, new MetricsRegistry(), log);
    const first = visit(guard);
    expect([first.let, visit(guard).let]).toEqual([true, true]);

    const third = visit(guard);
    expect(third).toMatchObject({ let: false, status: 503 });
    expect(Number(third.headers['Retry-After'])).toBeGreaterThanOrEqual(2);

    first.done();
    expect(visit(guard).let).toBe(true);
    expect(visit(guard).let).toBe(false);
  });

  it('always answers the load balancer and the monitoring', () => {
    const guard = shedLoad(0, new MetricsRegistry(), log);
    expect(visit(guard, '/health/ready').let).toBe(true);
    expect(visit(guard, '/metrics').let).toBe(true);
    expect(visit(guard).let).toBe(false);
  });

  it('turns people away while everything waits for the processor, and says how many', () => {
    const metrics = new MetricsRegistry();
    const guard = shedLoad(100, metrics, log);
    vi.advanceTimersByTime(250);
    expect(visit(guard).let).toBe(true);

    // Two seconds of work in one go: the timer comes far too late.
    const now = performance.now();
    const clock = vi.spyOn(performance, 'now').mockReturnValue(now + 2_250);
    vi.advanceTimersByTime(250);
    // Once is a hiccup.
    expect(visit(guard).let).toBe(true);

    clock.mockReturnValue(now + 4_500);
    vi.advanceTimersByTime(250);
    expect(visit(guard).let).toBe(false);
    expect(metrics.text()).toContain('http_requests_shed_total{reason="slow"} 1');

    clock.mockReturnValue(now + 4_750);
    vi.advanceTimersByTime(250);
    expect(visit(guard).let).toBe(true);
    clock.mockRestore();
  });

  it('writes one line about all of them, not one for each', () => {
    log.warn.mockClear();
    const guard = shedLoad(0, new MetricsRegistry(), log);
    for (let i = 0; i < 1000; i += 1) visit(guard);
    vi.advanceTimersByTime(30_000);
    expect(log.warn).toHaveBeenCalledTimes(1);
    expect(log.warn.mock.calls[0]![0]).toMatchObject({ turnedAway: 1000 });
  });
});
