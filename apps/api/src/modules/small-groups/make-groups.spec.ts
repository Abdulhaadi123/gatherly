import { type Candidate, makeGroups } from './make-groups.js';

const YEAR = 365.25 * 86_400_000;
const people = (count: number, years: (i: number) => number = () => 0): Candidate[] =>
  Array.from({ length: count }, (_, i) => ({
    id: `p${String(i).padStart(2, '0')}`,
    bornAt: years(i) * YEAR,
  }));

describe('making small groups', () => {
  it('makes groups of about seven, and none smaller than four', () => {
    expect(makeGroups(people(3), [])).toEqual([]);
    expect(makeGroups(people(7), []).map((g) => g.length)).toEqual([7]);
    expect(makeGroups(people(9), []).map((g) => g.length)).toEqual([5, 4]);
    expect(makeGroups(people(21), []).map((g) => g.length)).toEqual([7, 7, 7]);
    expect(makeGroups(people(16), []).map((g) => g.length)).toEqual([7, 5, 4]);
  });

  it('puts nobody in two groups', () => {
    const all = makeGroups(people(40), []).flat();
    expect(new Set(all).size).toBe(all.length);
  });

  it('keeps people of about the same age together', () => {
    const groups = makeGroups(
      people(10, (i) => (i < 5 ? 0 : 20)),
      [],
    );
    expect(groups).toEqual([
      ['p00', 'p01', 'p02', 'p03', 'p04'],
      ['p05', 'p06', 'p07', 'p08', 'p09'],
    ]);
  });

  it('never puts two people together when one blocked the other', () => {
    const groups = makeGroups(people(14), [['p01', 'p00']]);
    expect(groups.some((g) => g.includes('p00') && g.includes('p01'))).toBe(false);
    expect(groups.flat()).toContain('p01');
  });
});
