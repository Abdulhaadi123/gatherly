import { describe, expect, it } from 'vitest';
import { birthYears, daysInMonth, monthName, splitIsoDate, toIsoDate } from './birthday';

describe('splitIsoDate / toIsoDate', () => {
  it('round-trips a full date', () => {
    expect(splitIsoDate('2002-04-21')).toEqual({ day: '21', month: '4', year: '2002' });
    expect(toIsoDate({ day: '21', month: '4', year: '2002' })).toBe('2002-04-21');
    expect(toIsoDate({ day: '5', month: '11', year: '1999' })).toBe('1999-11-05');
  });

  it('is empty until all three parts are chosen', () => {
    expect(toIsoDate({ day: '', month: '4', year: '2002' })).toBe('');
    expect(toIsoDate({ day: '21', month: '4', year: '' })).toBe('');
    expect(splitIsoDate('')).toEqual({ day: '', month: '', year: '' });
    expect(splitIsoDate('not a date')).toEqual({ day: '', month: '', year: '' });
  });
});

describe('daysInMonth', () => {
  it('knows month lengths and leap years', () => {
    expect(daysInMonth(1, 2001)).toBe(31);
    expect(daysInMonth(4, 2001)).toBe(30);
    expect(daysInMonth(2, 2001)).toBe(28);
    expect(daysInMonth(2, 2004)).toBe(29);
    expect(daysInMonth(2, 1900)).toBe(28);
  });

  it('allows 29 February while no year is chosen yet', () => {
    expect(daysInMonth(2, null)).toBe(29);
  });
});

describe('birthYears', () => {
  it('lists the years of someone 18 to 100, newest first', () => {
    const years = birthYears(new Date('2026-12-16T00:00:00Z'));
    expect(years[0]).toBe(2008);
    expect(years.at(-1)).toBe(1926);
    expect(years).toHaveLength(83);
  });
});

describe('monthName', () => {
  it('names the months in English', () => {
    expect(monthName(1, 'en')).toBe('January');
    expect(monthName(12, 'en')).toBe('December');
  });
});
