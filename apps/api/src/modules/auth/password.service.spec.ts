import { describe, expect, it } from 'vitest';
import { PasswordService, weakPasswordReason } from './password.service.js';

const config = {
  get: (key: string) => ({ ARGON2_MEMORY_KIB: 1024, ARGON2_TIME_COST: 1 })[key],
};
const service = new PasswordService(config as never);

describe('weakPasswordReason', () => {
  it.each(['password', 'Password123', '12345678', 'aaaaaaaa'])('rejects %s', (password) => {
    expect(weakPasswordReason(password)).not.toBeNull();
  });

  it('rejects a password that contains the email name', () => {
    expect(weakPasswordReason('abdul-hadi-2026', 'abdul-hadi@example.com')).toMatch(/email/);
  });

  it('accepts a normal strong password', () => {
    expect(weakPasswordReason('river-Lamp-4821', 'abdul@example.com')).toBeNull();
  });

  it('does not reject short email names that appear by chance', () => {
    expect(weakPasswordReason('abcXYZ-98765', 'ab@example.com')).toBeNull();
  });
});

describe('PasswordService', () => {
  it('hashes with Argon2id and verifies', async () => {
    const hash = await service.hash('river-Lamp-4821');
    expect(hash.startsWith('$argon2id$')).toBe(true);
    expect(await service.verify(hash, 'river-Lamp-4821')).toBe(true);
    expect(await service.verify(hash, 'river-Lamp-4822')).toBe(false);
  });

  it('salts: the same password never hashes the same way twice', async () => {
    expect(await service.hash('same-password-1')).not.toBe(await service.hash('same-password-1'));
  });

  it('treats a malformed hash as a mismatch instead of throwing', async () => {
    expect(await service.verify('not-a-hash', 'x')).toBe(false);
  });

  it('dummy verification always fails', async () => {
    expect(await service.verifyAgainstDummy('anything')).toBe(false);
  });
});
