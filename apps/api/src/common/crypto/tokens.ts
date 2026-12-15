import { createHash, createHmac, randomBytes, randomInt, timingSafeEqual } from 'node:crypto';

/** URL-safe random secret (refresh tokens). 32 bytes = 256 bits of entropy. */
export function randomToken(bytes = 32): string {
  return randomBytes(bytes).toString('base64url');
}

/** Hex SHA-256. Refresh tokens and codes are stored only as this hash. */
export function sha256Hex(value: string): string {
  return createHash('sha256').update(value).digest('hex');
}

/** Constant-time string comparison (for hashes and codes). */
export function safeEqual(a: string, b: string): boolean {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  return left.length === right.length && timingSafeEqual(left, right);
}

/** Numeric one-time code such as "048213". Uses a CSPRNG, never Math.random. */
export function randomDigits(length = 6): string {
  return Array.from({ length }, () => randomInt(0, 10)).join('');
}

// No 0/O/1/I/L: friend codes are read aloud and typed by hand.
const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

/** Short shareable code, e.g. "K7QX2M9P". */
export function randomCode(length = 8): string {
  return Array.from({ length }, () => CODE_ALPHABET[randomInt(0, CODE_ALPHABET.length)]).join('');
}

/** Keyed hash (HMAC-SHA-256): short secrets such as 6-digit codes stay useless if only the database leaks. */
export function hmacHex(value: string, key: string): string {
  return createHmac('sha256', key).update(value).digest('hex');
}
