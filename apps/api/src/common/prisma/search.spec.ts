import { describe, expect, it } from 'vitest';
import { contains, plainPattern } from './search.js';

describe('text search', () => {
  it('takes the signs of LIKE for what they look like', () => {
    expect(plainPattern('100% a_b \\ c')).toBe('100\\% a\\_b \\\\ c');
    expect(contains('Sara')).toEqual({ contains: 'Sara', mode: 'insensitive' });
  });
});
