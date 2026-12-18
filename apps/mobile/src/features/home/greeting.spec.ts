import { describe, expect, it } from 'vitest';
import { firstName, partOfDay } from './greeting';

describe('partOfDay', () => {
  it.each([
    [4, 'evening'],
    [5, 'morning'],
    [11, 'morning'],
    [12, 'afternoon'],
    [16, 'afternoon'],
    [17, 'evening'],
    [23, 'evening'],
  ])('%i:00 is %s', (hour, expected) => {
    expect(partOfDay(hour)).toBe(expected);
  });
});

describe('firstName', () => {
  it('takes the first word, whatever the spacing', () => {
    expect(firstName('  Abdul   Hadi ')).toBe('Abdul');
    expect(firstName('Sara')).toBe('Sara');
    expect(firstName('')).toBe('');
  });
});
