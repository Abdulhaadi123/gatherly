import { ApiError } from '@gatherly/api-client';
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { ReportReason } from '@/features/friends/queries';
import { normalizeImageType, sendToStorage } from '@/features/profile/upload';
import { api, request } from '@/lib/api';
import { pagedQuery } from '@/lib/paging';
import { type PlanDraft, toRequest } from './logic';

const PAGE = 20;

// ── Types from the contract ──────────────────────────────────────────────────────────
const fetchPlans = (circleId: string | undefined, cursor?: string) =>
  request(() => api.GET('/v1/plans', { params: { query: { circleId, cursor, limit: PAGE } } }));
export type Plan = Awaited<ReturnType<typeof fetchPlans>>['items'][number];

const fetchPlan = (planId: string) =>
  request(() => api.GET('/v1/plans/{planId}', { params: { path: { planId } } }));
export type PlanDetail = Awaited<ReturnType<typeof fetchPlan>>;

// ── Reading ──────────────────────────────────────────────────────────────────────────
/** The plans of my city that are for me, or (with `circleId`) the plans of one circle. */
export const usePlans = (circleId?: string) =>
  useInfiniteQuery(
    pagedQuery(['plans', 'list', circleId ?? 'city'], (cursor) => fetchPlans(circleId, cursor)),
  );

export const usePlan = (planId: string) =>
  useQuery({ queryKey: ['plans', 'detail', planId], queryFn: () => fetchPlan(planId) });

export const usePlanRequests = (planId: string) =>
  useInfiniteQuery(
    pagedQuery(['plans', 'requests', planId], (cursor) =>
      request(() =>
        api.GET('/v1/plans/{planId}/requests', {
          params: { path: { planId }, query: { cursor, limit: PAGE } },
        }),
      ),
    ),
  );

// ── Changing ─────────────────────────────────────────────────────────────────────────
/** After any change to a plan or to who is in it, plan lists and pages are refetched. */
function usePlanMutation<V, R>(call: (variables: V) => Promise<R>) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: call,
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: ['plans'] });
      void client.invalidateQueries({ queryKey: ['notifications'] });
    },
  });
}

/** Uploads the cover if there is one, then posts the plan. */
export async function createPlan(input: { draft: PlanDraft; circleId?: string }) {
  let coverKey: string | undefined;
  const cover = input.draft.cover;
  if (cover) {
    const contentType = normalizeImageType(cover.mimeType, cover.uri);
    if (!contentType)
      throw new ApiError(400, 'unsupported_image', 'Use a JPEG, PNG or WebP picture.');
    const ticket = await request(() =>
      api.POST('/v1/plans/cover-upload-url', { body: { contentType, sizeBytes: cover.sizeBytes } }),
    );
    await sendToStorage(ticket, cover, contentType);
    coverKey = ticket.key;
  }
  return request(() =>
    api.POST('/v1/plans', { body: toRequest(input.draft, input.circleId, coverKey) }),
  );
}

export const useCreatePlan = () => usePlanMutation(createPlan);

export const useJoinPlan = () =>
  usePlanMutation((planId: string) =>
    request(() => api.POST('/v1/plans/{planId}/join', { params: { path: { planId } } })),
  );

export const useLeavePlan = () =>
  usePlanMutation((planId: string) =>
    request(() => api.DELETE('/v1/plans/{planId}/participation', { params: { path: { planId } } })),
  );

export const useCancelPlan = () =>
  usePlanMutation((planId: string) =>
    request(() => api.DELETE('/v1/plans/{planId}', { params: { path: { planId } } })),
  );

export const useAnswerTag = (planId: string) =>
  usePlanMutation((decision: 'accept' | 'decline') =>
    request(() =>
      api.POST('/v1/plans/{planId}/tag', { params: { path: { planId } }, body: { decision } }),
    ),
  );

export const useDecidePlanRequest = (planId: string) =>
  usePlanMutation((v: { userId: string; decision: 'accept' | 'decline' }) =>
    request(() =>
      api.POST('/v1/plans/{planId}/requests/{userId}', {
        params: { path: { planId, userId: v.userId } },
        body: { decision: v.decision },
      }),
    ),
  );

export const reportPlan = (planId: string, reason: ReportReason) =>
  request(() =>
    api.POST('/v1/plans/{planId}/report', { params: { path: { planId } }, body: { reason } }),
  );
