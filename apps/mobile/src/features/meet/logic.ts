/**
 * Hours and minutes until something ends, never below zero. To the nearest minute, so a phone a few
 * seconds behind the server does not read "12 h 1 min" for a 12-hour boost.
 */
export function timeLeft(endsAt: string, now = Date.now()): { hours: number; minutes: number } {
  const ms = new Date(endsAt).getTime() - now;
  const minutes = ms > 0 ? Math.max(1, Math.round(ms / 60_000)) : 0;
  return { hours: Math.floor(minutes / 60), minutes: minutes % 60 };
}

/** "Rs 1,000.00", the way the stores write it. */
export function storePrice(amount: number): string {
  const [whole, cents] = amount.toFixed(2).split('.') as [string, string];
  return `Rs ${whole.replace(/\B(?=(\d{3})+$)/g, ',')}.${cents}`;
}

/** What a month's price comes to per week, and how much that saves over paying weekly. */
export function monthlyValue(monthly: number, weekly: number) {
  const aWeek = (monthly * 12) / 52;
  return { aWeek, savedPercent: Math.round((1 - aWeek / weekly) * 100) };
}

/** The boost age slider. Its last stop means "no upper limit". */
export const AGE_MIN = 18;
export const AGE_OPEN = 61;

export interface AgeRange {
  min: number;
  max: number;
}

/** Move one end of the range; the two ends never cross. */
export function moveEnd(range: AgeRange, end: keyof AgeRange, to: number): AgeRange {
  const value = Math.round(Math.min(AGE_OPEN, Math.max(AGE_MIN, to)));
  return end === 'min'
    ? { ...range, min: Math.min(value, range.max) }
    : { ...range, max: Math.max(value, range.min) };
}

/** What the API is asked for: an end left at the slider's edge is no limit at all. */
export function boostAges({ min, max }: AgeRange): { minAge?: number; maxAge?: number } {
  return {
    minAge: min > AGE_MIN ? min : undefined,
    maxAge: max < AGE_OPEN ? max : undefined,
  };
}

/** People still to be shown: the server's batch without those I have just answered. */
export function stillWaiting<T extends { id: string }>(
  batch: T[],
  answered: ReadonlySet<string>,
): T[] {
  return batch.filter((person) => !answered.has(person.id));
}
