'use server';

import { attempt } from '../api';
import { type FormState, settled, text } from '../form';

export async function verifyPaymentAction(id: string): Promise<FormState> {
  return settled(
    await attempt((api) =>
      api.POST('/v1/admin/payments/{id}/verify', { params: { path: { id } } }),
    ),
    ['/payments'],
  );
}

export async function rejectPaymentAction(
  id: string,
  _prev: FormState,
  data: FormData,
): Promise<FormState> {
  return settled(
    await attempt((api) =>
      api.POST('/v1/admin/payments/{id}/reject', {
        params: { path: { id } },
        body: { reason: text(data, 'reason') || undefined },
      }),
    ),
    ['/payments'],
  );
}

export async function refundAction(
  id: string,
  step: 'approve' | 'reject' | 'paid',
): Promise<FormState> {
  const params = { params: { path: { id } } };
  return settled(
    await attempt((api) =>
      step === 'approve'
        ? api.POST('/v1/admin/refunds/{id}/approve', params)
        : step === 'reject'
          ? api.POST('/v1/admin/refunds/{id}/reject', params)
          : api.POST('/v1/admin/refunds/{id}/paid', params),
    ),
    ['/payments'],
  );
}

export async function payOutAction(
  hostId: string,
  _prev: FormState,
  data: FormData,
): Promise<FormState> {
  return settled(
    await attempt((api) =>
      api.POST('/v1/admin/payouts', {
        body: { hostId, reference: text(data, 'reference') },
      }),
    ),
    ['/payments'],
  );
}

export async function paymentInstructionsAction(
  _prev: FormState,
  data: FormData,
): Promise<FormState> {
  return settled(
    await attempt((api) =>
      api.PUT('/v1/admin/payment-instructions', {
        body: { instructions: text(data, 'instructions') },
      }),
    ),
    ['/payments'],
  );
}

export async function grantMeetAction(_prev: FormState, data: FormData): Promise<FormState> {
  const what = text(data, 'grant');
  const result = await attempt((api) =>
    api.POST('/v1/admin/subscriptions', {
      body: {
        email: text(data, 'email'),
        grant: what === 'weekly' || what === 'premium' || what === 'boost' ? what : 'monthly',
        reason: text(data, 'reason'),
      },
    }),
  );
  return settled(result, ['/subscriptions'], 'Given.');
}
