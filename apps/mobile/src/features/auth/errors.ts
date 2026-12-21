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
  'plan_not_found',
  'event_not_found',
  'event_full',
  'ticket_sold_out',
  'registration_closed',
  'event_not_for_you',
  'own_event',
  'payment_under_review',
  'use_refund',
  'reference_used',
  'nothing_to_pay',
  'payout_account_required',
  'capacity_below_seats',
  'cannot_review',
  'already_reviewed',
  'ticket_type_required',
  'refund_already_requested',
  'payment_not_found',
  'not_event_host',
  'can_only_invite_friends',
  'plan_over',
  'can_only_tag_friends',
  'not_plan_author',
  'members_only',
  'post_not_found',
  'comment_not_found',
  'invalid_vote',
  'poll_not_found',
  'cannot_report_self',
  'circle_name_taken',
  'too_many_pending',
  'city_required',
  'invalid_photo_key',
  'photo_not_uploaded',
  'invalid_photo',
  'circle_not_found',
  'banned_from_circle',
  'owner_cannot_leave',
  'not_circle_admin',
  'not_a_member',
  'request_not_found',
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
