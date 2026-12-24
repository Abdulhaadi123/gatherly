import { describe, expect, it } from 'vitest';
import { createOneOf } from './one-of';

describe('createOneOf', () => {
  it('has at most one, and can have none', () => {
    const playing = createOneOf();
    expect(playing.is('a')).toBe(false);
    playing.set('a');
    playing.set('b');
    expect([playing.is('a'), playing.is('b')]).toEqual([false, true]);
    playing.set(null);
    expect(playing.is('b')).toBe(false);
  });
});
