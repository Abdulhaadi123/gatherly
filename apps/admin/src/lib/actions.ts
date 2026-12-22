'use server';

import { ApiError, unwrap } from '@gatherly/api-client';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { attempt, publicApi } from './api';
import { clearToken, saveToken } from './session';

export interface FormState {
  error?: string;
  done?: string;
}

const text = (data: FormData, key: string): string => String(data.get(key) ?? '').trim();

// ── Sign in and two-factor ────────────────────────────────────────────────────────────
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

// ── Review actions (bound with the target id in the page) ─────────────────────────────
export async function userAction(
  id: string,
  action: 'approve' | 'request-changes' | 'suspend' | 'ban' | 'restore',
  _prev: FormState,
  data: FormData,
): Promise<FormState> {
  const reason = text(data, 'reason');
  const path = { params: { path: { id } } };
  const result = await attempt((api) => {
    switch (action) {
      case 'approve':
        return api.POST('/v1/admin/users/{id}/approve', path);
      case 'request-changes':
        return api.POST('/v1/admin/users/{id}/request-changes', { ...path, body: { reason } });
      case 'suspend':
        return api.POST('/v1/admin/users/{id}/suspend', { ...path, body: { reason } });
      case 'ban':
        return api.POST('/v1/admin/users/{id}/ban', { ...path, body: { reason } });
      case 'restore':
        return api.POST('/v1/admin/users/{id}/restore', {
          ...path,
          body: { reason: reason || undefined },
        });
    }
  });
  if (!result.ok) return { error: result.message };
  revalidatePath('/users');
  revalidatePath(`/users/${id}`);
  return { done: 'Done.' };
}

export async function decideRequestAction(
  id: string,
  decision: 'approve' | 'reject',
  _prev: FormState,
  data: FormData,
): Promise<FormState> {
  const reason = text(data, 'reason');
  const result = await attempt((api) =>
    api.PATCH('/v1/admin/change-requests/{id}', {
      params: { path: { id } },
      body: { decision, reason: reason || undefined },
    }),
  );
  if (!result.ok) return { error: result.message };
  revalidatePath('/requests');
  return { done: 'Done.' };
}

export async function decideCircleAction(
  id: string,
  decision: 'approve' | 'reject',
  _prev: FormState,
  data: FormData,
): Promise<FormState> {
  const reason = text(data, 'reason');
  const result = await attempt((api) =>
    api.PATCH('/v1/admin/circles/{id}', {
      params: { path: { id } },
      body: {
        decision,
        reason: reason || undefined,
        // Only the approve form has the box; a ticked box means "people must ask to join".
        requiresApproval:
          decision === 'approve' ? data.get('requiresApproval') === 'on' : undefined,
      },
    }),
  );
  if (!result.ok) return { error: result.message };
  revalidatePath('/circles');
  return { done: 'Done.' };
}

export async function archiveCircleAction(
  id: string,
  _prev: FormState,
  data: FormData,
): Promise<FormState> {
  const reason = text(data, 'reason');
  const result = await attempt((api) =>
    api.POST('/v1/admin/circles/{id}/archive', {
      params: { path: { id } },
      body: { reason: reason || undefined },
    }),
  );
  if (!result.ok) return { error: result.message };
  revalidatePath('/circles');
  return { done: 'Done.' };
}

export async function takeDownReportAction(
  id: string,
  _prev: FormState,
  data: FormData,
): Promise<FormState> {
  const resolution = text(data, 'resolution');
  const result = await attempt((api) =>
    api.POST('/v1/admin/reports/{id}/take-down', {
      params: { path: { id } },
      body: { resolution: resolution || undefined },
    }),
  );
  if (!result.ok) return { error: result.message };
  revalidatePath('/reports');
  return { done: 'Taken down.' };
}

export async function resolveReportAction(
  id: string,
  status: 'REVIEWING' | 'ACTIONED' | 'DISMISSED',
  _prev: FormState,
  data: FormData,
): Promise<FormState> {
  const resolution = text(data, 'resolution');
  const result = await attempt((api) =>
    api.PATCH('/v1/admin/reports/{id}', {
      params: { path: { id } },
      body: { status, resolution: resolution || undefined },
    }),
  );
  if (!result.ok) return { error: result.message };
  revalidatePath('/reports');
  return { done: 'Done.' };
}

// ── Payments ──────────────────────────────────────────────────────────────────────────
const paid = (result: { ok: boolean; message?: string }): FormState => {
  if (!result.ok) return { error: result.message ?? 'That did not work.' };
  revalidatePath('/payments');
  return { done: 'Done.' };
};

export async function verifyPaymentAction(id: string): Promise<FormState> {
  return paid(
    await attempt((api) =>
      api.POST('/v1/admin/payments/{id}/verify', { params: { path: { id } } }),
    ),
  );
}

export async function rejectPaymentAction(
  id: string,
  _prev: FormState,
  data: FormData,
): Promise<FormState> {
  return paid(
    await attempt((api) =>
      api.POST('/v1/admin/payments/{id}/reject', {
        params: { path: { id } },
        body: { reason: text(data, 'reason') || undefined },
      }),
    ),
  );
}

export async function refundAction(
  id: string,
  step: 'approve' | 'reject' | 'paid',
): Promise<FormState> {
  const params = { params: { path: { id } } };
  return paid(
    await attempt((api) =>
      step === 'approve'
        ? api.POST('/v1/admin/refunds/{id}/approve', params)
        : step === 'reject'
          ? api.POST('/v1/admin/refunds/{id}/reject', params)
          : api.POST('/v1/admin/refunds/{id}/paid', params),
    ),
  );
}

export async function payOutAction(
  hostId: string,
  _prev: FormState,
  data: FormData,
): Promise<FormState> {
  return paid(
    await attempt((api) =>
      api.POST('/v1/admin/payouts', {
        body: { hostId, reference: text(data, 'reference') },
      }),
    ),
  );
}

export async function paymentInstructionsAction(
  _prev: FormState,
  data: FormData,
): Promise<FormState> {
  return paid(
    await attempt((api) =>
      api.PUT('/v1/admin/payment-instructions', {
        body: { instructions: text(data, 'instructions') },
      }),
    ),
  );
}

// ── Events ────────────────────────────────────────────────────────────────────────────
export async function featureEventAction(id: string, featured: boolean): Promise<FormState> {
  const result = await attempt((api) =>
    api.PATCH('/v1/admin/events/{id}/featured', { params: { path: { id } }, body: { featured } }),
  );
  if (!result.ok) return { error: result.message };
  revalidatePath('/events');
  return { done: 'Done.' };
}

export async function cancelEventAction(
  id: string,
  _prev: FormState,
  data: FormData,
): Promise<FormState> {
  const result = await attempt((api) =>
    api.POST('/v1/admin/events/{id}/cancel', {
      params: { path: { id } },
      body: { reason: text(data, 'reason') || undefined },
    }),
  );
  if (!result.ok) return { error: result.message };
  revalidatePath('/events');
  return { done: 'Done.' };
}
