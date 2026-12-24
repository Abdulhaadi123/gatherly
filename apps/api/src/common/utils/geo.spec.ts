import { describe, expect, it } from 'vitest';
import { kilometresBetween, roughly } from './geo.js';

describe('distance', () => {
  const lahore = { latitude: 31.52, longitude: 74.36 };

  it('measures between two places', () => {
    const multan = { latitude: 30.2, longitude: 71.47 };
    expect(kilometresBetween(lahore, multan)).toBeGreaterThan(300);
    expect(kilometresBetween(lahore, multan)).toBeLessThan(330);
  });

  it('never says someone is closer than a kilometre', () => {
    expect(kilometresBetween(lahore, lahore)).toBe(1);
  });

  it('keeps about a kilometre of a position', () => {
    expect(roughly(31.520437)).toBe(31.52);
    expect(roughly(-0.005)).toBe(-0);
  });
});
