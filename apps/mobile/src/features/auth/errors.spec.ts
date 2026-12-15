import { ApiError } from '@gatherly/api-client';
import { describe, expect, it } from 'vitest';
import ar from '@/i18n/locales/ar.json';
import en from '@/i18n/locales/en.json';
import { KNOWN_ERROR_CODES, errorKey } from './errors';

describe('errorKey', () => {
  it('maps known API codes to their message key', () => {
    expect(errorKey(new ApiError(401, 'invalid_credentials', 'x'))).toBe(
      'errors.invalid_credentials',
    );
  });

  it('explains being offline, rate limits and server trouble', () => {
    expect(errorKey(new ApiError(0, 'network_error', 'x'))).toBe('errors.network');
    expect(errorKey(new ApiError(429, 'something_new', 'x'))).toBe('errors.rate_limited');
    expect(errorKey(new ApiError(503, 'unavailable', 'x'))).toBe('errors.server');
  });

  it('falls back to a generic message for anything unexpected, never the raw server text', () => {
    expect(errorKey(new ApiError(400, 'weird_new_code', 'secret server detail'))).toBe(
      'errors.generic',
    );
    expect(errorKey(new Error('boom'))).toBe('errors.generic');
    expect(errorKey(null)).toBe('errors.generic');
  });

  it('has an English and an Arabic message for every known code', () => {
    const errors = (locale: { errors: Record<string, string> }) => Object.keys(locale.errors);
    for (const code of KNOWN_ERROR_CODES) {
      expect(errors(en)).toContain(code);
      expect(errors(ar)).toContain(code);
    }
    for (const generic of ['network', 'server', 'generic', 'rate_limited']) {
      expect(errors(en)).toContain(generic);
      expect(errors(ar)).toContain(generic);
    }
  });
});
