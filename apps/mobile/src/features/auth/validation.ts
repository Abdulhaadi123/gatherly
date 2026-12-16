/**
 * Client-side form checks: instant feedback before a request is made. The server still validates
 * everything again; these only save the round trip. Each returns an i18n key or null.
 */
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export const validateEmail = (value: string): string | null =>
  EMAIL.test(value.trim()) ? null : 'validation.email';

export const validatePassword = (value: string): string | null =>
  value.length >= 8 ? null : 'validation.passwordShort';

export const validateDisplayName = (value: string): string | null => {
  const name = value.trim().replace(/\s+/g, ' ');
  return name.length >= 2 && name.length <= 60 ? null : 'validation.name';
};

/** The confirm-password box must repeat the password exactly. */
export const validatePasswordMatch = (password: string, confirm: string): string | null =>
  password === confirm ? null : 'validation.passwordMismatch';

export const validateCode = (value: string): string | null =>
  /^\d{6}$/.test(value.trim()) ? null : 'validation.code';

/** YYYY-MM-DD and at least 18 years old. */
export function validateBirthday(value: string, now: Date = new Date()): string | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value.trim());
  if (!match) return 'validation.birthdayFormat';
  const [, y, m, d] = match.map(Number) as [number, number, number, number];
  const date = new Date(Date.UTC(y, m - 1, d));
  if (date.getUTCFullYear() !== y || date.getUTCMonth() !== m - 1 || date.getUTCDate() !== d)
    return 'validation.birthdayFormat';
  let age = now.getUTCFullYear() - y;
  if (now.getUTCMonth() < m - 1 || (now.getUTCMonth() === m - 1 && now.getUTCDate() < d)) age -= 1;
  return age >= 18 && age <= 100 ? null : 'validation.age';
}

/** Returns the first failing key of a list of [value, validator] pairs, by field. */
export function validateAll<T extends Record<string, string>>(
  values: T,
  rules: { [K in keyof T]?: (value: string) => string | null },
): Partial<Record<keyof T, string>> {
  const errors: Partial<Record<keyof T, string>> = {};
  for (const key of Object.keys(rules) as (keyof T)[]) {
    const error = rules[key]?.(values[key] as string);
    if (error) errors[key] = error;
  }
  return errors;
}
