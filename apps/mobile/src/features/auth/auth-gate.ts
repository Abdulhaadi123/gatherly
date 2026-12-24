import type { SessionState } from './session-manager';

export type AppArea = 'splash' | 'auth' | 'onboarding' | 'pending' | 'app';

/**
 * Which part of the app a person belongs in right now. One pure function decides it, so the
 * rule ("pending profiles wait, banned people leave") is the same everywhere and is tested.
 */
export function areaFor(session: SessionState): AppArea {
  if (session.status === 'loading') return 'splash';
  if (session.status === 'signed_out') return 'auth';
  if (session.user === null) return 'splash';
  if (session.user.status === 'ACTIVE') return 'app';
  // New accounts finish the sign-up steps first; once the profile is sent for review they wait for approval.
  if (session.user.status === 'PENDING_APPROVAL' && !session.user.onboardingCompleted)
    return 'onboarding';
  return 'pending';
}
