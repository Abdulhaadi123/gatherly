import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { ReportReason } from '@/features/friends/queries';
import { type Picture, uploadPicture } from '@/features/media/upload';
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

const myPlans = (path: '/v1/plans/mine' | '/v1/plans/joined', key: string) =>
  pagedQuery(['plans', 'list', key], (cursor) =>
    request(() => api.GET(path, { params: { query: { cursor, limit: PAGE } } })),
  );

/** Plans I made. */
export const useMyPlans = (enabled = true) =>
  useInfiniteQuery({ ...myPlans('/v1/plans/mine', 'mine'), enabled });

/** Plans somebody made that I may see, for their profile. */
export const usePlansOf = (userId: string) =>
  useInfiniteQuery(
    pagedQuery(['plans', 'list', 'of', userId], (cursor) =>
      request(() =>
        api.GET('/v1/users/{id}/plans', {
          params: { path: { id: userId }, query: { cursor, limit: PAGE } },
        }),
      ),
    ),
  );

/** Plans I asked to join or am in. */
export const useJoinedPlans = (enabled = true) =>
  useInfiniteQuery({ ...myPlans('/v1/plans/joined', 'joined'), enabled });

const DECK_KEY = ['plans', 'deck'] as const;
interface DeckData {
  pages: { items: Plan[]; hasSkipped: boolean }[];
}

/** City plans still waiting for an answer. */
export const useDeck = () =>
  useInfiniteQuery(
    pagedQuery([...DECK_KEY], (cursor) =>
      request(() => api.GET('/v1/plans/deck', { params: { query: { cursor, limit: PAGE } } })),
    ),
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

export const uploadPlanCover = (picture: Picture) =>
  uploadPicture(picture, (body) => request(() => api.POST('/v1/plans/cover-upload-url', { body })));

/** Uploads the cover if there is one, then posts the plan. */
export async function createPlan(input: { draft: PlanDraft; circleId?: string }) {
  const { cover } = input.draft;
  const coverKey = cover ? await uploadPlanCover(cover) : undefined;
  return request(() =>
    api.POST('/v1/plans', { body: toRequest(input.draft, input.circleId, coverKey) }),
  );
}

export const useCreatePlan = () => usePlanMutation(createPlan);

export const useJoinPlan = () =>
  usePlanMutation((planId: string) =>
    request(() => api.POST('/v1/plans/{planId}/join', { params: { path: { planId } } })),
  );

/**
 * Answering a card. The card leaves the cached deck at once and the deck is not read again, so
 * the next card does not flicker; if the answer fails, the deck is reloaded and the card returns.
 */
export function useAnswerCard() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ planId, choice }: { planId: string; choice: 'join' | 'skip' }) => {
      const params = { params: { path: { planId } } };
      return choice === 'join'
        ? request(() => api.POST('/v1/plans/{planId}/join', params))
        : request(() => api.PUT('/v1/plans/{planId}/skip', params));
    },
    onMutate: ({ planId, choice }) =>
      client.setQueriesData<DeckData>({ queryKey: DECK_KEY }, (data) =>
        data
          ? {
              ...data,
              pages: data.pages.map((page) => ({
                ...page,
                hasSkipped: page.hasSkipped || choice === 'skip',
                items: page.items.filter((plan) => plan.id !== planId),
              })),
            }
          : data,
      ),
    onSuccess: (_result, { planId, choice }) => {
      if (choice === 'skip') return;
      void client.invalidateQueries({ queryKey: ['plans', 'list'] });
      void client.invalidateQueries({ queryKey: ['plans', 'joined'] });
      void client.invalidateQueries({ queryKey: ['plans', 'detail', planId] });
    },
    onError: () => void client.invalidateQueries({ queryKey: DECK_KEY }),
  });
}

/** Puts the swiped-past plans back into the deck. */
export const useResetSkips = () =>
  usePlanMutation(() => request(() => api.DELETE('/v1/plans/skips')));

export const useLeavePlan = () =>
  usePlanMutation((planId: string) =>
    request(() => api.DELETE('/v1/plans/{planId}/participation', { params: { path: { planId } } })),
  );

export const useUpdatePlan = (planId: string) =>
  usePlanMutation((changes: { coverKey?: string; isOpen?: boolean }) =>
    request(() => api.PATCH('/v1/plans/{planId}', { params: { path: { planId } }, body: changes })),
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
