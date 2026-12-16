/** Helpers for the day / month / year pickers. Dates travel as YYYY-MM-DD strings, like the API expects. */
export interface BirthdayParts {
  /** Each part is a plain number as text, or '' while nothing is chosen. */
  day: string;
  month: string;
  year: string;
}

const pad = (n: number) => String(n).padStart(2, '0');

export function splitIsoDate(iso: string): BirthdayParts {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!match) return { day: '', month: '', year: '' };
  return {
    year: String(Number(match[1])),
    month: String(Number(match[2])),
    day: String(Number(match[3])),
  };
}

/** '' until all three parts are chosen. */
export function toIsoDate({ day, month, year }: BirthdayParts): string {
  if (!day || !month || !year) return '';
  return `${year}-${pad(Number(month))}-${pad(Number(day))}`;
}

/** 29 for February in a leap year, and so on. Without a year, February is allowed 29 days. */
export function daysInMonth(month: number, year: number | null): number {
  return new Date(Date.UTC(year ?? 2000, month, 0)).getUTCDate();
}

/** The years someone can be born in to be 18 to 100 today, newest first. */
export function birthYears(now: Date = new Date()): number[] {
  const newest = now.getUTCFullYear() - 18;
  return Array.from({ length: 83 }, (_, i) => newest - i);
}

const FALLBACK_MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

/** "April", or "أبريل" in Arabic. Falls back to English where the phone has no locale data. */
export function monthName(month: number, locale: string): string {
  try {
    const name = new Date(Date.UTC(2000, month - 1, 1)).toLocaleString(locale, {
      month: 'long',
      timeZone: 'UTC',
    });
    if (name) return name;
  } catch {
    // fall through to the English list
  }
  return FALLBACK_MONTHS[month - 1] ?? String(month);
}
