import { ApiError } from '@gatherly/api-client';

/** Every error code the API can return that a screen explains in words (translated under `errors.*`). */
export const KNOWN_ERROR_CODES = [
  'invalid_credentials',
  'email_taken',
  'weak_password',
  'too_many_attempts',
  'account_banned',
  'account_suspended',
  'invalid_code',
  'resend_too_soon',
  'already_verified',
  'validation_failed',
  'rate_limited',
  'request_declined',
  'request_exists',
  'already_connected',
  'user_not_found',
  'code_not_found',
  'photo_limit',
  'photo_too_large',
  'unsupported_image',
  'upload_failed',
  'birthday_locked',
  'gender_locked',
  'request_pending',
  'unknown_city',
  'already_reported',
  'cannot_connect_self',
  'too_many_requests',
  'unknown_skill',
  'unknown_question',
  'unknown_interest',
  'onboarding_incomplete',
] as const;

const KNOWN = new Set<string>(KNOWN_ERROR_CODES);

/** Turns any thrown value into the i18n key of a friendly message. Never shows raw server text. */
export function errorKey(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.status === 0 || error.code === 'network_error') return 'errors.network';
    if (KNOWN.has(error.code)) return `errors.${error.code}`;
    if (error.status === 429) return 'errors.rate_limited';
    if (error.status >= 500) return 'errors.server';
  }
  return 'errors.generic';
}
