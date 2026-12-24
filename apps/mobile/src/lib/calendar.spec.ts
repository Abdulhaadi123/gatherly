import { describe, expect, it } from 'vitest';
import { monthOf, monthWeeks, shiftMonth, toDayKey } from './calendar';

describe('month grid', () => {
  it('starts on Monday, in weeks of seven, and holds every day', () => {
    // December 2026 begins on a Tuesday and ends on a Thursday.
    const weeks = monthWeeks({ year: 2026, month: 11 });
    expect(weeks.every((week) => week.length === 7)).toBe(true);
    expect(weeks[0]).toEqual([null, 1, 2, 3, 4, 5, 6]);
    expect(weeks.at(-1)).toEqual([28, 29, 30, 31, null, null, null]);
    expect(monthWeeks({ year: 2027, month: 1 }).flat().filter(Boolean)).toHaveLength(28);
  });

  it('walks across years and writes days the same way everywhere', () => {
    expect(shiftMonth({ year: 2026, month: 11 }, 1)).toEqual({ year: 2027, month: 0 });
    expect(monthOf('2027-03-09')).toEqual({ year: 2027, month: 2 });
    expect(toDayKey(new Date(2027, 0, 5, 23, 59))).toBe('2027-01-05');
  });
});
