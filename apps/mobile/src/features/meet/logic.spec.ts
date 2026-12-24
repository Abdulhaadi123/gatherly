import { describe, expect, it } from 'vitest';
import {
  AGE_OPEN,
  boostAges,
  monthlyValue,
  moveEnd,
  storePrice,
  stillWaiting,
  timeLeft,
} from './logic';

describe('meet helpers', () => {
  const now = Date.parse('2026-01-01T10:00:00Z');

  it('counts down in hours and minutes', () => {
    expect(timeLeft('2026-01-01T12:30:00Z', now)).toEqual({ hours: 2, minutes: 30 });
    expect(timeLeft('2026-01-01T10:00:30Z', now)).toEqual({ hours: 0, minutes: 1 });
    expect(timeLeft('2026-01-01T09:00:00Z', now)).toEqual({ hours: 0, minutes: 0 });
    expect(timeLeft('2026-01-01T22:00:08Z', now)).toEqual({ hours: 12, minutes: 0 });
  });

  it('writes prices and compares a month with weeks', () => {
    expect(storePrice(1000)).toBe('Rs 1,000.00');
    expect(storePrice(500)).toBe('Rs 500.00');
    const value = monthlyValue(1000, 500);
    expect(value.aWeek.toFixed(2)).toBe('230.77');
    expect(value.savedPercent).toBe(54);
  });

  it('keeps the two ends of the age range in order and inside the slider', () => {
    const range = { min: 20, max: 30 };
    expect(moveEnd(range, 'min', 40)).toEqual({ min: 30, max: 30 });
    expect(moveEnd(range, 'max', 10)).toEqual({ min: 20, max: 20 });
    expect(moveEnd(range, 'max', 99)).toEqual({ min: 20, max: AGE_OPEN });
    expect(boostAges({ min: 18, max: AGE_OPEN })).toEqual({});
    expect(boostAges(range)).toEqual({ minAge: 20, maxAge: 30 });
  });

  it('never brings back somebody already answered', () => {
    const batch = [{ id: 'a' }, { id: 'b' }];
    expect(stillWaiting(batch, new Set(['a']))).toEqual([{ id: 'b' }]);
  });
});
