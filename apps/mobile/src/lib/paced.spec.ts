import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Paced } from './paced';

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

describe('paced work', () => {
  it('runs at once, and then once for everything that came in between', () => {
    const done: string[] = [];
    const work = new Paced<string>((value) => done.push(value));
    work.push('a', 1000);
    expect(done).toEqual(['a']);
    work.push('b', 1000);
    vi.advanceTimersByTime(400);
    work.push('c', 1000);
    vi.advanceTimersByTime(599);
    expect(done).toEqual(['a']);
    vi.advanceTimersByTime(1);
    expect(done).toEqual(['a', 'c']);
    vi.advanceTimersByTime(5000);
    work.push('d', 1000);
    expect(done).toEqual(['a', 'c', 'd']);
  });

  it('can be told not to wait, and then says nothing twice', () => {
    const done: string[] = [];
    const work = new Paced<string>((value) => done.push(value));
    work.push('a', 1000);
    work.push('b', 1000);
    work.flush();
    work.flush();
    vi.advanceTimersByTime(5000);
    expect(done).toEqual(['a', 'b']);
  });
});
