'use server';

import { revalidatePath } from 'next/cache';
import { attempt } from '../api';
import { type FormState, settled, text } from '../form';

export async function userAction(
  id: string,
  action:
    | 'approve'
    | 'request-changes'
    | 'suspend'
    | 'ban'
    | 'restore'
    | 'warn'
    | 'mute'
    | 'unmute'
    | 'tier'
    | 'moderator-badge',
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
      case 'warn':
        return api.POST('/v1/admin/users/{id}/warn', { ...path, body: { reason } });
      case 'mute':
        return api.POST('/v1/admin/users/{id}/mute', {
          ...path,
          body: { reason, hours: Number(text(data, 'hours')) },
        });
      case 'unmute':
        return api.POST('/v1/admin/users/{id}/unmute', path);
      case 'tier':
        return api.POST('/v1/admin/users/{id}/tier', {
          ...path,
          body: { tier: Number(text(data, 'tier')) },
        });
      case 'moderator-badge':
        return api.POST('/v1/admin/users/{id}/moderator-badge', {
          ...path,
          body: { on: text(data, 'on') === 'yes' },
        });
    }
  });
  return settled(result, ['/users', `/users/${id}`]);
}

/** Takes the verified tick away. The person reads the reason; a moderator decides their next check. */
export async function unverifyAction(
  id: string,
  _prev: FormState,
  data: FormData,
): Promise<FormState> {
  const result = await attempt((api) =>
    api.POST('/v1/admin/users/{id}/unverify', {
      params: { path: { id } },
      body: { reason: text(data, 'reason') },
    }),
  );
  return settled(result, [`/users/${id}`, '/verification']);
}

/** For somebody who asked by mail. The address they wrote from is checked by the API: there is no way back. */
export async function eraseUserAction(
  id: string,
  _prev: FormState,
  data: FormData,
): Promise<FormState> {
  const result = await attempt((api) =>
    api.POST('/v1/admin/users/{id}/erase', {
      params: { path: { id } },
      body: { email: text(data, 'email'), reason: text(data, 'reason') },
    }),
  );
  return settled(result, ['/users', `/users/${id}`], 'The account is deleted.');
}

export async function approveManyAction(_prev: FormState, data: FormData): Promise<FormState> {
  const ids = data.getAll('ids').map(String);
  if (ids.length === 0) return { error: 'Tick the people to approve first.' };
  const result = await attempt((api) => api.POST('/v1/admin/users/approve', { body: { ids } }));
  if (!result.ok) return { error: result.message };
  const left = result.data.skipped.length;
  return settled(
    result,
    ['/users', '/'],
    `${result.data.approved.length} approved.${left > 0 ? ` ${left} could not be: still signing up, or decided already.` : ''}`,
  );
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
  return settled(result, ['/requests']);
}

export async function faceCheckAction(
  id: string,
  decision: 'approve' | 'reject',
  _prev: FormState,
  data: FormData,
): Promise<FormState> {
  const path = { params: { path: { id } } };
  const result = await attempt((api) =>
    decision === 'approve'
      ? api.POST('/v1/admin/face-checks/{id}/approve', path)
      : api.POST('/v1/admin/face-checks/{id}/reject', {
          ...path,
          body: { reason: text(data, 'reason') },
        }),
  );
  // A check can close itself (the photo changed), so the queue is read again either way.
  revalidatePath('/verification');
  if (!result.ok) return { error: result.message };
  return { done: decision === 'approve' ? 'Verified.' : 'Turned down.' };
}

export async function appealAction(
  id: string,
  decision: 'accept' | 'reject',
  _prev: FormState,
  data: FormData,
): Promise<FormState> {
  const reason = text(data, 'reason');
  const path = { params: { path: { id } } };
  const result = await attempt((api) =>
    decision === 'accept'
      ? api.POST('/v1/admin/appeals/{id}/accept', {
          ...path,
          body: { reason: reason || undefined },
        })
      : api.POST('/v1/admin/appeals/{id}/reject', { ...path, body: { reason } }),
  );
  return settled(result, ['/appeals', '/users'], 'Done. They have been sent an email.');
}
