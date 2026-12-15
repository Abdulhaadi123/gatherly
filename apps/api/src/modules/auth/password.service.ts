import { hash, verify } from '@node-rs/argon2';
import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Env } from '../../config/env.schema.js';

// The ten passwords attackers try first. A tiny list stops the worst choices at zero cost;
// real strength comes from length and the login lockout.
const COMMON_PASSWORDS = new Set([
  'password',
  'password1',
  'password123',
  '12345678',
  '123456789',
  '1234567890',
  'qwerty123',
  'iloveyou',
  'abc12345',
  '11111111',
  '00000000',
  'gatherly',
  'gatherly123',
]);

/** Returns a reason when the password is too weak, otherwise null. */
export function weakPasswordReason(password: string, email?: string): string | null {
  const lower = password.toLowerCase();
  if (COMMON_PASSWORDS.has(lower)) return 'This password is too common.';
  if (new Set(password).size < 3) return 'This password is too simple.';
  const local = email?.split('@')[0]?.toLowerCase();
  if (local && local.length >= 4 && lower.includes(local))
    return 'Do not use your email in your password.';
  return null;
}

/** Argon2id hashing (memory-hard, the OWASP first choice). Cost is configurable per environment. */
@Injectable()
export class PasswordService {
  private readonly options;
  // Verified against when the account does not exist, so "unknown email" takes as long as "wrong password".
  private dummyHash: Promise<string> | null = null;

  constructor(config: ConfigService<Env, true>) {
    this.options = {
      // Argon2id is the library default; password.service.spec.ts asserts the $argon2id$ prefix.
      memoryCost: config.get('ARGON2_MEMORY_KIB', { infer: true }),
      timeCost: config.get('ARGON2_TIME_COST', { infer: true }),
      parallelism: 1,
    };
  }

  hash(password: string): Promise<string> {
    return hash(password, this.options);
  }

  async verify(storedHash: string, password: string): Promise<boolean> {
    try {
      return await verify(storedHash, password);
    } catch {
      return false; // malformed hash: treat as a mismatch, never as an error that leaks state
    }
  }

  /** Burns the same time as a real check. Always returns false. */
  async verifyAgainstDummy(password: string): Promise<false> {
    this.dummyHash ??= this.hash('dummy-password-for-timing');
    await this.verify(await this.dummyHash, password);
    return false;
  }
}
