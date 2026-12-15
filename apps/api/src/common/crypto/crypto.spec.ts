import { randomBytes } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { decrypt, encrypt } from './encryption.js';
import { base32Decode, base32Encode, totpCode, verifyTotp } from './totp.js';
import { randomCode, randomDigits, randomToken, safeEqual, sha256Hex } from './tokens.js';

const KEY = randomBytes(32).toString('base64');

describe('encryption', () => {
  it('round-trips and never repeats a ciphertext', () => {
    const a = encrypt('PK36SCBL0000001123456702', KEY);
    const b = encrypt('PK36SCBL0000001123456702', KEY);
    expect(a).not.toBe(b);
    expect(a).not.toContain('PK36');
    expect(decrypt(a, KEY)).toBe('PK36SCBL0000001123456702');
  });

  it('fails when the data is tampered with or the key is wrong', () => {
    const sealed = encrypt('secret', KEY);
    const [v, iv, tag, ct] = sealed.split('.');
    const flipped = `${v}.${iv}.${tag}.${ct!.slice(0, -2)}AA`;
    expect(() => decrypt(flipped, KEY)).toThrow();
    expect(() => decrypt(sealed, randomBytes(32).toString('base64'))).toThrow();
  });

  it('rejects an unknown version', () => {
    expect(() => decrypt('v9.a.b.c', KEY)).toThrow(/Unsupported/);
  });
});

describe('totp (RFC 6238 test vectors, SHA-1)', () => {
  // RFC 6238 Appendix B uses the ASCII secret "12345678901234567890".
  const secret = base32Encode(Buffer.from('12345678901234567890'));
  const vectors: Array<[number, string]> = [
    [59, '94287082'],
    [1111111109, '07081804'],
    [1234567890, '89005924'],
    [2000000000, '69279037'],
  ];

  it.each(vectors)('matches the published code at t=%i', (seconds, expected8) => {
    // The RFC lists 8-digit codes; the 6-digit code is their last six digits.
    expect(totpCode(secret, seconds * 1000)).toBe(expected8.slice(-6));
  });

  it('accepts one step of clock drift but not more', () => {
    const now = 1_700_000_000_000;
    const code = totpCode(secret, now);
    expect(verifyTotp(secret, code, now)).toBe(true);
    expect(verifyTotp(secret, code, now + 30_000)).toBe(true);
    expect(verifyTotp(secret, code, now + 120_000)).toBe(false);
  });

  it('rejects malformed codes', () => {
    expect(verifyTotp(secret, '12345', 0)).toBe(false);
    expect(verifyTotp(secret, 'abcdef', 0)).toBe(false);
  });

  it('base32 round-trips', () => {
    const bytes = randomBytes(20);
    expect(base32Decode(base32Encode(bytes)).equals(bytes)).toBe(true);
  });
});

describe('tokens', () => {
  it('generates distinct high-entropy tokens', () => {
    expect(randomToken()).not.toBe(randomToken());
    expect(randomToken()).toHaveLength(43);
  });

  it('hashes deterministically', () => {
    expect(sha256Hex('a')).toBe(sha256Hex('a'));
    expect(sha256Hex('a')).toHaveLength(64);
  });

  it('compares in constant time and handles different lengths', () => {
    expect(safeEqual('abc', 'abc')).toBe(true);
    expect(safeEqual('abc', 'abd')).toBe(false);
    expect(safeEqual('abc', 'abcd')).toBe(false);
  });

  it('makes numeric codes and unambiguous friend codes', () => {
    expect(randomDigits(6)).toMatch(/^\d{6}$/);
    expect(randomCode(8)).toMatch(/^[A-HJKMNP-Z2-9]{8}$/);
  });
});
