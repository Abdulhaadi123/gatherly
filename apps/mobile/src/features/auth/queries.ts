import { unwrap } from '@gatherly/api-client';
import { useQuery } from '@tanstack/react-query';
import { i18n } from '@/i18n';
import { unregisterPush } from '@/features/notifications/push';
import { api, request } from '@/lib/api';
import { publicApi } from '@/lib/public-api';
import { session } from '@/lib/session';

const appLanguage = () => (i18n.language === 'ar' ? 'ar' : 'en');

/**
 * Creates the account and signs in. The person then finishes the sign-up steps and their profile waits
 * for an admin's approval. Calling this means they ticked "I agree to the Terms...", which the server records.
 */
export async function registerWithEmail(input: {
  email: string;
  password: string;
  displayName: string;
}) {
  const result = unwrap(
    await publicApi.POST('/v1/auth/email/register', {
      body: { ...input, language: appLanguage(), acceptTerms: true },
    }),
  );
  await session.signIn(result.tokens, result.user);
  return result.user;
}

export async function loginWithEmail(input: { email: string; password: string }) {
  const result = unwrap(await publicApi.POST('/v1/auth/email/login', { body: input }));
  await session.signIn(result.tokens, result.user);
  return result.user;
}

export const verifyEmail = (code: string) =>
  request(() => api.POST('/v1/auth/email/verify', { body: { code } }));
export const resendVerification = () => request(() => api.POST('/v1/auth/email/resend'));

export const forgotPassword = async (email: string) =>
  unwrap(await publicApi.POST('/v1/auth/password/forgot', { body: { email } }));
export const resetPassword = async (input: { email: string; code: string; newPassword: string }) =>
  unwrap(await publicApi.POST('/v1/auth/password/reset', { body: input }));
export const changePassword = (input: { currentPassword: string; newPassword: string }) =>
  request(() => api.POST('/v1/auth/password/change', { body: input }));

export function useLoginMethods() {
  return useQuery({
    queryKey: ['login-methods'],
    queryFn: () => request(() => api.GET('/v1/auth/methods')),
  });
}

/** Signs out this phone: tells the server (best effort) and forgets the tokens. The root clears the cache. */
export async function signOut(): Promise<void> {
  await unregisterPush();
  await api.POST('/v1/auth/logout').catch(() => undefined);
  await session.signOut();
}

/** Signs out every phone and browser, this one too. Throws when the server could not be told. */
export async function signOutEverywhere(): Promise<void> {
  await request(() => api.POST('/v1/auth/logout-all'));
  await session.signOut();
}

/** Throws, and changes nothing, when the server could not be told. */
export async function deactivateAccount(): Promise<void> {
  await request(() => api.POST('/v1/me/deactivate'));
  await session.signOut();
}

export async function deleteAccount(password: string): Promise<void> {
  await request(() => api.POST('/v1/me/delete-account', { body: { password } }));
  await session.signOut();
}
