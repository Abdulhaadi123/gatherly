import { describe, expect, it } from 'vitest';
import { firstName, partOfDay } from './greeting';

describe('partOfDay', () => {
  it.each([
    [4, 'night'],
    [5, 'morning'],
    [11, 'morning'],
    [12, 'afternoon'],
    [16, 'afternoon'],
    [17, 'evening'],
    [21, 'evening'],
    [22, 'night'],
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
