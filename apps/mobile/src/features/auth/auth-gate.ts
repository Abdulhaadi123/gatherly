import type { SessionState } from './session-manager';

export type AppArea = 'splash' | 'auth' | 'pending' | 'app';

/**
 * Which part of the app a person belongs in right now. One pure function decides it, so the
 * rule ("pending profiles wait, banned people leave") is the same everywhere and is tested.
 */
export function areaFor(session: SessionState): AppArea {
  if (session.status === 'loading') return 'splash';
  if (session.status === 'signed_out') return 'auth';
  // Signed in but the profile is not approved yet (or we do not know yet: be careful, show the waiting room).
  if (session.user?.status === 'ACTIVE') return 'app';
  return session.user === null ? 'splash' : 'pending';
}

/** Route group for an area. */
export const ROUTE_FOR_AREA: Record<Exclude<AppArea, 'splash'>, string> = {
  auth: '/(auth)/welcome',
  pending: '/pending',
  app: '/(tabs)',
};
