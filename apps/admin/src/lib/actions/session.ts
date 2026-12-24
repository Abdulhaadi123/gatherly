'use server';

import { ApiError, unwrap } from '@gatherly/api-client';
import { redirect } from 'next/navigation';
import { attempt, publicApi } from '../api';
import { type FormState, text } from '../form';
import { clearToken, saveToken } from '../session';

export async function loginAction(_prev: FormState, data: FormData): Promise<FormState> {
  const totp = text(data, 'totp');
  let target = '/';
  try {
    const session = unwrap(
      await publicApi.POST('/v1/admin/auth/login', {
        body: {
          email: text(data, 'email'),
          password: String(data.get('password') ?? ''),
          ...(totp ? { totp } : {}),
        },
      }),
    );
    await saveToken(session.token, session.expiresIn);
    if (session.requiresTwoFactorSetup) target = '/setup-2fa';
  } catch (error) {
    if (error instanceof ApiError) {
      if (error.code === 'totp_required')
        return { error: 'Enter the 6-digit code from your authenticator app.' };
      return { error: error.message };
    }
    throw error;
  }
  redirect(target);
}

export async function beginTwoFactorAction() {
  const result = await attempt((api) => api.POST('/v1/admin/auth/2fa/setup'));
  return result.ok
    ? { secret: result.data.secret, otpauthUrl: result.data.otpauthUrl }
    : { error: result.message };
}

export async function confirmTwoFactorAction(_prev: FormState, data: FormData): Promise<FormState> {
  const result = await attempt((api) =>
    api.POST('/v1/admin/auth/2fa/confirm', { body: { code: text(data, 'code') } }),
  );
  if (!result.ok) return { error: result.message };
  await saveToken(result.data.token, result.data.expiresIn);
  redirect('/');
}

export async function logoutAction() {
  await clearToken();
  redirect('/login');
}
