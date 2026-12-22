import { describe, expect, it } from 'vitest';
import { clockOf, dayLabel, mergeNewestFirst, newClientId, sameBlock, startsDay } from './logic';

const at = (h: number, m = 0, day = 10) => new Date(2027, 0, day, h, m).toISOString();
const msg = (id: string, sender: string, time: string, kind = 'TEXT') => ({
  id,
  sender: { id: sender },
  createdAt: time,
  kind,
});

describe('chat logic', () => {
  it('merges pages without repeats, keeping the newer copy', () => {
    const merged = mergeNewestFirst(
      [
        { id: '3', text: 'c' },
        { id: '2', text: 'edited' },
      ],
      [
        { id: '2', text: 'old' },
        { id: '1', text: 'a' },
      ],
    );
    expect(merged.map((m) => m.text)).toEqual(['c', 'edited', 'a']);
  });

  it('splits days and groups one person’s quick messages', () => {
    expect(startsDay({ createdAt: at(9) }, undefined)).toBe(true);
    expect(startsDay({ createdAt: at(9) }, { createdAt: at(23, 0, 9) })).toBe(true);
    expect(sameBlock(msg('2', 'a', at(9, 3)), msg('1', 'a', at(9, 0)))).toBe(true);
    expect(sameBlock(msg('2', 'a', at(9, 30)), msg('1', 'a', at(9, 0)))).toBe(false);
    expect(sameBlock(msg('2', 'b', at(9, 1)), msg('1', 'a', at(9, 0)))).toBe(false);
  });

  it('makes client ids the server accepts', () => {
    const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
    expect(newClientId()).toMatch(uuid);
    expect(newClientId(() => 0.999999)).toMatch(uuid);
    expect(newClientId()).not.toBe(newClientId());
  });

  it('names today and yesterday, and times voice notes', () => {
    const now = new Date(2027, 0, 10, 12);
    expect(dayLabel(at(1), now)).toBe('today');
    expect(dayLabel(at(22, 0, 9), now)).toBe('yesterday');
    expect(dayLabel(at(9, 0, 3), now)).toBe('date');
    expect(clockOf(65_400)).toBe('1:05');
  });
});
