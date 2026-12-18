import { ApiError } from '@gatherly/api-client';
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, request } from '@/lib/api';
import { pagedQuery } from '@/lib/paging';
import { normalizeImageType, type PickedFile, sendToStorage } from '@/features/profile/upload';
import type { CircleCategory } from './categories';
import type { CircleDraft } from './create-circle';

const PAGE = 20;

// ── Types from the contract ──────────────────────────────────────────────────────────
const fetchDiscover = (filters: DiscoverFilters, cursor?: string) =>
  request(() =>
    api.GET('/v1/circles', {
      params: {
        query: { category: filters.category, q: filters.q, cursor, limit: PAGE },
      },
    }),
  );
export type CircleCard = Awaited<ReturnType<typeof fetchDiscover>>['items'][number];

const fetchCircle = (id: string) =>
  request(() => api.GET('/v1/circles/{circleId}', { params: { path: { circleId: id } } }));
export type CircleDetail = Awaited<ReturnType<typeof fetchCircle>>;
export type MyStatus = CircleCard['myStatus'];

export interface DiscoverFilters {
  category?: CircleCategory;
  /** Part of a name (2 or more characters). */
  q?: string;
}

// ── Lists ────────────────────────────────────────────────────────────────────────────
/** "Suggested for you": your city's circles first, then the others. */
export const useDiscoverCircles = (filters: DiscoverFilters) =>
  useInfiniteQuery(
    pagedQuery(['circles', 'discover', filters.category ?? 'all', filters.q ?? ''], (cursor) =>
      fetchDiscover(filters, cursor),
    ),
  );

export const useMyCircles = () =>
  useInfiniteQuery(
    pagedQuery(['circles', 'mine'], (cursor) =>
      request(() => api.GET('/v1/circles/mine', { params: { query: { cursor, limit: PAGE } } })),
    ),
  );

export const useCircle = (id: string) =>
  useQuery({ queryKey: ['circles', 'detail', id], queryFn: () => fetchCircle(id) });

export const useCircleMembers = (id: string, enabled = true) =>
  useInfiniteQuery({
    ...pagedQuery(['circles', 'members', id], (cursor) =>
      request(() =>
        api.GET('/v1/circles/{circleId}/members', {
          params: { path: { circleId: id }, query: { cursor, limit: PAGE } },
        }),
      ),
    ),
    enabled,
  });

export const useJoinRequests = (id: string, enabled = true) =>
  useInfiniteQuery({
    ...pagedQuery(['circles', 'requests', id], (cursor) =>
      request(() =>
        api.GET('/v1/circles/{circleId}/requests', {
          params: { path: { circleId: id }, query: { cursor, limit: PAGE } },
        }),
      ),
    ),
    enabled,
  });

export const useInvitable = (id: string) =>
  useInfiniteQuery(
    pagedQuery(['circles', 'invitable', id], (cursor) =>
      request(() =>
        api.GET('/v1/circles/{circleId}/invitable', {
          params: { path: { circleId: id }, query: { cursor, limit: PAGE } },
        }),
      ),
    ),
  );

// ── Actions ──────────────────────────────────────────────────────────────────────────
/** After anything changes who is in a circle, the lists and the circle page are refetched. */
function useCircleMutation<V, R>(call: (variables: V) => Promise<R>) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: call,
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['circles'] });
      void queryClient.invalidateQueries({ queryKey: ['notifications'] });
    },
  });
}

export const useJoinCircle = () =>
  useCircleMutation((id: string) =>
    request(() => api.POST('/v1/circles/{circleId}/join', { params: { path: { circleId: id } } })),
  );

export const useLeaveCircle = () =>
  useCircleMutation((id: string) =>
    request(() =>
      api.DELETE('/v1/circles/{circleId}/membership', { params: { path: { circleId: id } } }),
    ),
  );

export const useDecideRequest = (circleId: string) =>
  useCircleMutation((v: { userId: string; decision: 'accept' | 'decline' }) =>
    request(() =>
      api.POST('/v1/circles/{circleId}/requests/{userId}', {
        params: { path: { circleId, userId: v.userId } },
        body: { decision: v.decision },
      }),
    ),
  );

export const useInviteToCircle = (circleId: string) =>
  useCircleMutation((userIds: string[]) =>
    request(() =>
      api.POST('/v1/circles/{circleId}/invites', {
        params: { path: { circleId } },
        body: { userIds },
      }),
    ),
  );

/** Uploads the cover straight to storage, then submits the circle for review. */
export async function createCircle(draft: CircleDraft) {
  const cover = draft.cover;
  if (!cover || !draft.category) throw new ApiError(400, 'validation_failed', 'Incomplete circle.');
  const contentType = normalizeImageType(cover.mimeType, cover.uri);
  if (!contentType)
    throw new ApiError(400, 'unsupported_image', 'Use a JPEG, PNG or WebP picture.');

  const ticket = await request(() =>
    api.POST('/v1/circles/cover-upload-url', {
      body: { contentType, sizeBytes: cover.sizeBytes },
    }),
  );
  await sendToStorage(ticket, cover as PickedFile, contentType);
  return request(() =>
    api.POST('/v1/circles', {
      body: {
        name: draft.name.trim().replace(/\s+/g, ' '),
        description: draft.description.trim(),
        category: draft.category!,
        skillId: draft.skillChoice ?? null,
        coverKey: ticket.key,
        showCreator: draft.showCreator,
      },
    }),
  );
}

export const useCreateCircle = () => useCircleMutation(createCircle);
