/** Every connection keeps the plan of every named statement in memory, so there cannot be any number. */
const MAX_NAMES = 250;
/** A statement that comes this often will come again. */
const OFTEN = 5;
const MAX_REMEMBERED = 2_000;
/** To the driver, an empty name is no name. */
const NONE = '';
/** The end of a statement that sorts what it found and keeps one page of it. */
const PAGE = /ORDER BY [^()]*LIMIT \S+(\s+OFFSET \S+)?\s*$/;

/** Whether one plan can serve a statement whatever its values are. */
export const nameable = (sql: string) => !PAGE.test(sql);

/**
 * Gives the statements that come again and again a name. Postgres then keeps how it answers them;
 * without a name it works that out anew each time, which for our lists takes several times longer than
 * the answer itself. The rare ones stay without.
 *
 * So do statements that look for a page of a list. The plan Postgres keeps is made without knowing the
 * values, for a city of average size; for the largest one it can be thirty times slower.
 */
export function statementNames(maxNames = MAX_NAMES) {
  const names = new Map<string, string>();
  const seen = new Map<string, number>();
  return ({ sql }: { sql: string }): string => {
    const known = names.get(sql);
    if (known) return known;
    if (names.size >= maxNames || !nameable(sql)) return NONE;
    const times = (seen.get(sql) ?? 0) + 1;
    if (times < OFTEN) {
      if (seen.size >= MAX_REMEMBERED) seen.clear();
      seen.set(sql, times);
      return NONE;
    }
    seen.delete(sql);
    const name = `s${names.size + 1}`;
    names.set(sql, name);
    return name;
  };
}
