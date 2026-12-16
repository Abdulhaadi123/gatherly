import { describe, expect, it } from 'vitest';
import {
  validateAll,
  validateBirthday,
  validateCode,
  validateDisplayName,
  validateEmail,
  validatePassword,
  validatePasswordMatch,
} from './validation';

describe('validators', () => {
  it('email', () => {
    expect(validateEmail(' a@b.co ')).toBeNull();
    for (const bad of ['', 'a', 'a@b', 'a b@c.com', '@c.com'])
      expect(validateEmail(bad)).toBe('validation.email');
  });

  it('the confirm-password box must repeat the password exactly', () => {
    expect(validatePasswordMatch('abc12345', 'abc12345')).toBeNull();
    expect(validatePasswordMatch('abc12345', 'abc12346')).toBe('validation.passwordMismatch');
    expect(validatePasswordMatch('abc12345', '')).toBe('validation.passwordMismatch');
    expect(validatePasswordMatch('abc12345', 'ABC12345')).toBe('validation.passwordMismatch');
  });

  it('password needs 8 characters', () => {
    expect(validatePassword('12345678')).toBeNull();
    expect(validatePassword('1234567')).toBe('validation.passwordShort');
  });

  it('name is 2 to 60 characters after tidying spaces', () => {
    expect(validateDisplayName('  Al  ')).toBeNull();
    expect(validateDisplayName('A')).toBe('validation.name');
    expect(validateDisplayName('x'.repeat(61))).toBe('validation.name');
  });

  it('code is exactly six digits', () => {
    expect(validateCode('048213')).toBeNull();
    for (const bad of ['12345', '1234567', 'abcdef', ''])
      expect(validateCode(bad)).toBe('validation.code');
  });
});

describe('validateBirthday', () => {
  const now = new Date('2026-06-15T00:00:00Z');

  it('accepts adults and rejects the wrong format or impossible dates', () => {
    expect(validateBirthday('2000-01-31', now)).toBeNull();
    for (const bad of ['31-01-2000', '2000/01/31', '2000-13-01', '2001-02-29', '']) {
      expect(validateBirthday(bad, now)).toBe('validation.birthdayFormat');
    }
  });

  it('enforces 18+ exactly on the birthday', () => {
    expect(validateBirthday('2008-06-15', now)).toBeNull();
    expect(validateBirthday('2008-06-16', now)).toBe('validation.age');
    expect(validateBirthday('1900-01-01', now)).toBe('validation.age');
  });
});

describe('validateAll', () => {
  it('collects the failing fields only', () => {
    const errors = validateAll(
      { email: 'nope', password: 'longenough' },
      { email: validateEmail, password: validatePassword },
    );
    expect(errors).toEqual({ email: 'validation.email' });
  });
});
