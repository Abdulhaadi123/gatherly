/** Whole years between a birth date and `now` (UTC dates, no time zones involved). */
export function ageOn(dateOfBirth: Date, now: Date = new Date()): number {
  let age = now.getUTCFullYear() - dateOfBirth.getUTCFullYear();
  const beforeBirthday =
    now.getUTCMonth() < dateOfBirth.getUTCMonth() ||
    (now.getUTCMonth() === dateOfBirth.getUTCMonth() &&
      now.getUTCDate() < dateOfBirth.getUTCDate());
  if (beforeBirthday) age -= 1;
  return age;
}

export const MIN_AGE = 18;
export const MAX_AGE = 100;

/**
 * Others never see an exact age: a five-year window centred on it ("23-27"), never below 18.
 * It hides the exact value while staying useful for matching.
 */
export function ageRange(age: number): string {
  return `${Math.max(MIN_AGE, age - 2)}-${Math.max(MIN_AGE, age - 2) + 4}`;
}
