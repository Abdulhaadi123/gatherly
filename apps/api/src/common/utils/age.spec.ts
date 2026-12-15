import { describe, expect, it } from 'vitest';
import { ageOn, ageRange } from './age.js';

const day = (iso: string) => new Date(`${iso}T00:00:00Z`);

describe('ageOn', () => {
  it('counts whole years and handles the birthday itself', () => {
    expect(ageOn(day('2000-06-15'), day('2026-06-14'))).toBe(25);
    expect(ageOn(day('2000-06-15'), day('2026-06-15'))).toBe(26);
    expect(ageOn(day('2000-12-31'), day('2026-01-01'))).toBe(25);
  });

  it('copes with leap-day birthdays', () => {
    expect(ageOn(day('2004-02-29'), day('2026-02-28'))).toBe(21);
    expect(ageOn(day('2004-02-29'), day('2026-03-01'))).toBe(22);
  });
});

describe('ageRange', () => {
  it('shows a five-year window around the real age', () => {
    expect(ageRange(25)).toBe('23-27');
    expect(ageRange(40)).toBe('38-42');
  });

  it('never shows anyone as younger than 18', () => {
    expect(ageRange(18)).toBe('18-22');
    expect(ageRange(19)).toBe('18-22');
  });
});
