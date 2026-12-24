import { describe, expect, it } from 'vitest';
import { clampShape } from './picture-shape';

describe('clampShape', () => {
  it('keeps ordinary shapes and stops at the extremes', () => {
    expect(clampShape(1200, 900)).toBeCloseTo(4 / 3);
    expect(clampShape(100, 1000)).toBe(9 / 16);
    expect(clampShape(1000, 100)).toBe(2);
  });

  it('says nothing about a picture without a size', () => {
    expect(clampShape(0, 10)).toBeNull();
  });
});
