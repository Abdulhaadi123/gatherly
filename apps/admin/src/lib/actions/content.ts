'use server';

import { attempt } from '../api';
import { type FormState, settled, text } from '../form';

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
  return settled(result, ['/circles']);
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
  return settled(result, ['/circles']);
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
  return settled(result, ['/reports'], 'Taken down.');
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
  return settled(result, ['/reports']);
}

export async function featureEventAction(id: string, featured: boolean): Promise<FormState> {
  const result = await attempt((api) =>
    api.PATCH('/v1/admin/events/{id}/featured', { params: { path: { id } }, body: { featured } }),
  );
  return settled(result, ['/events']);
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
  return settled(result, ['/events']);
}

export async function pinPostAction(id: string, pinned: boolean): Promise<FormState> {
  const result = await attempt((api) =>
    api.PATCH('/v1/admin/posts/{id}/pinned', { params: { path: { id } }, body: { pinned } }),
  );
  return settled(result, ['/posts']);
}

export async function decideListingAction(
  id: string,
  decision: 'approve' | 'reject' | 'remove',
  _prev: FormState,
  data: FormData,
): Promise<FormState> {
  const result = await attempt((api) =>
    api.PATCH('/v1/admin/listings/{id}', {
      params: { path: { id } },
      body: { decision, reason: text(data, 'reason') || undefined },
    }),
  );
  return settled(result, ['/thrift']);
}

export async function blockedWordsAction(_prev: FormState, data: FormData): Promise<FormState> {
  const words = text(data, 'words')
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);
  const result = await attempt((api) => api.PUT('/v1/admin/blocked-words', { body: { words } }));
  return settled(result, ['/words']);
}
