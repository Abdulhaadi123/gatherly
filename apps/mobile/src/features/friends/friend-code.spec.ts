import { describe, expect, it } from 'vitest';
import { cleanCode, showCode } from './friend-code';

describe('friend codes', () => {
  it('shows a dash in the middle, also while typing', () => {
    expect(showCode('p2jqk6x6')).toBe('P2JQ-K6X6');
    expect(showCode('P2JQ')).toBe('P2JQ');
    expect(showCode('P2JQK')).toBe('P2JQ-K');
  });

  it('lets the dash be deleted with the letter after it', () => {
    expect(showCode('P2JQ-')).toBe('P2JQ');
  });

  it('reads a pasted code whatever is around it', () => {
    expect(cleanCode(' p2jq-k6x6 ')).toBe('P2JQK6X6');
    expect(cleanCode('P2JQ K6X6 77')).toBe('P2JQK6X6');
  });
});
