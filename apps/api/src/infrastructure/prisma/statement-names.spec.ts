import { describe, expect, it } from 'vitest';
import { statementNames } from './statement-names.js';

describe('statementNames', () => {
  const ask = (name: ReturnType<typeof statementNames>, sql: string, times: number) =>
    Array.from({ length: times }, () => name({ sql }));

  it('names a statement once it has come often, and always the same', () => {
    const name = statementNames();
    expect(ask(name, 'SELECT 1', 6)).toEqual(['', '', '', '', 's1', 's1']);
    expect(ask(name, 'SELECT 2', 5).at(-1)).toBe('s2');
    expect(name({ sql: 'SELECT 1' })).toBe('s1');
  });

  it('leaves lists alone: a plan made for an average city is a bad one for the largest', () => {
    const name = statementNames();
    const page = 'SELECT "id" FROM "posts" WHERE ("cityId" = $1) ORDER BY "id" DESC LIMIT $2';
    expect(ask(name, page, 9).at(-1)).toBe('');
    expect(ask(name, `${page} OFFSET $3`, 9).at(-1)).toBe('');
    const inside =
      'SELECT * FROM a, LATERAL (SELECT 1 FROM b ORDER BY 1 LIMIT $1) WHERE a."id" = $2';
    expect(ask(name, inside, 5).at(-1)).toBe('s1');
  });

  it('stops at a number of names, because every connection keeps them all', () => {
    const name = statementNames(1);
    ask(name, 'SELECT 1', 5);
    expect(ask(name, 'SELECT 2', 9).at(-1)).toBe('');
    expect(name({ sql: 'SELECT 1' })).toBe('s1');
  });
});
