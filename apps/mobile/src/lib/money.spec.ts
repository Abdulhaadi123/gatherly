import { describe, expect, it } from 'vitest';
import { rupees, toMinor } from './money';

describe('money', () => {
  it('writes paisa as rupees', () => {
    expect(rupees(150_000)).toBe('Rs 1,500');
    expect(rupees(150_050)).toBe('Rs 1,500.50');
  });

  it('reads what people type', () => {
    expect(toMinor('300')).toBe(30_000);
    expect(toMinor(' 1,500.50 ')).toBe(150_050);
    expect(toMinor('19.99')).toBe(1999);
    for (const wrong of ['', 'abc', '-5', '1.234', '12345678901'])
      expect(toMinor(wrong)).toBeNull();
  });
});
