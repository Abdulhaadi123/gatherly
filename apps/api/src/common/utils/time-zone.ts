/** Our cities by country; one time zone each until we open in a country that has several. */
const BY_COUNTRY: Record<string, string> = { PK: 'Asia/Karachi' };
export const timeZoneOf = (country: string): string => BY_COUNTRY[country] ?? 'UTC';

const DAY_MS = 86_400_000;

/** What the clock on the wall says there, written as if it were UTC. */
export function wallClock(at: Date, timeZone: string): Date {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    hourCycle: 'h23',
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
    hour: 'numeric',
    minute: 'numeric',
    second: 'numeric',
  }).formatToParts(at);
  const get = (type: string) => Number(parts.find((p) => p.type === type)!.value);
  return new Date(
    Date.UTC(get('year'), get('month') - 1, get('day'), get('hour'), get('minute'), get('second')),
  );
}

/** The moment a day began there. `day` is a date written as UTC midnight. */
export function startOfDay(day: Date, timeZone: string): Date {
  const guess = new Date(day.getTime() - (wallClock(day, timeZone).getTime() - day.getTime()));
  // Around a clock change the first guess is an hour off; measured again from there it is right.
  return new Date(guess.getTime() - (wallClock(guess, timeZone).getTime() - day.getTime()));
}

/** The last Monday there, as a date written as UTC midnight. */
export function lastMonday(at: Date, timeZone: string): Date {
  const wall = wallClock(at, timeZone);
  const sinceMonday = (wall.getUTCDay() + 6) % 7;
  return new Date(Math.floor(wall.getTime() / DAY_MS) * DAY_MS - sinceMonday * DAY_MS);
}

/** Today there if it is that day of the week (Sunday is 0), or the next one, written as UTC midnight. */
export function nextWeekday(at: Date, timeZone: string, weekday: number): Date {
  const wall = wallClock(at, timeZone);
  const ahead = (weekday - wall.getUTCDay() + 7) % 7;
  return new Date(Math.floor(wall.getTime() / DAY_MS) * DAY_MS + ahead * DAY_MS);
}
