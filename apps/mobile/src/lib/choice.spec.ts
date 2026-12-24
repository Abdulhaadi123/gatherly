import { describe, expect, it } from 'vitest';
import { toggleChoice } from './choice';

describe('a tap on a choice', () => {
  it('replaces when only one may be chosen', () => {
    expect(toggleChoice(['a'], 'b', 1)).toEqual(['b']);
  });

  it('adds, removes and stops at the limit', () => {
    expect(toggleChoice(['a'], 'b', 2)).toEqual(['a', 'b']);
    expect(toggleChoice(['a', 'b'], 'a', 2)).toEqual(['b']);
    expect(toggleChoice(['a', 'b'], 'c', 2)).toEqual(['a', 'b']);
  });
});
