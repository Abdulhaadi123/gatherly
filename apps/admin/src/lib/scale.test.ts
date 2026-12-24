import { describe, expect, it } from 'vitest';
import { niceTop } from './scale';

describe('niceTop', () => {
  it('is a clean number at or above the biggest value', () => {
    expect(niceTop([])).toBe(1);
    expect(niceTop([0, 0])).toBe(1);
    expect(niceTop([3, 2])).toBe(5);
    expect(niceTop([10])).toBe(10);
    expect(niceTop([11])).toBe(20);
    expect(niceTop([501, 4])).toBe(1000);
  });
});
