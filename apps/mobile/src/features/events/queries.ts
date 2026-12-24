import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { ReportReason } from '@/features/friends/queries';
import { type Picture, uploadPicture } from '@/features/media/upload';
import { api, request } from '@/lib/api';
import { pagedQuery } from '@/lib/paging';
import { useInfiniteQuery, useQuery } from '@/lib/query';
import { type changesTo, type EventCategory, type EventDraft, toRequest } from './logic';

const PAGE = 20;

export interface EventFilters {
  when?: 'upcoming' | 'past';
  category?: EventCategory;
  circleId?: string;
  hostId?: string;
  going?: boolean;
  q?: string;
  topic?: 'coffee' | 'boardGames' | 'art' | 'sports';
}

const fetchEvents = (filters: EventFilters, cursor?: string) =>
  request(() =>
    api.GET('/v1/events', {
      params: {
        query: {
          ...filters,
          when: filters.when ?? 'upcoming',
          going: filters.going ? 'true' : undefined,
          cursor,
          limit: PAGE,
        },
      },
    }),
  );
export type EventCard = Awaited<ReturnType<typeof fetchEvents>>['items'][number];

const fetchEvent = (eventId: string) =>
  request(() => api.GET('/v1/events/{eventId}', { params: { path: { eventId } } }));
export type EventDetail = Awaited<ReturnType<typeof fetchEvent>>;

export const useEvents = (filters: EventFilters = {}, enabled = true) =>
  useInfiniteQuery({
    ...pagedQuery(['events', 'list', filters], (cursor) => fetchEvents(filters, cursor)),
    enabled,
  });

export const useHostedEvents = (enabled = true) =>
  useInfiniteQuery({
    ...pagedQuery(['events', 'hosting'], (cursor) =>
      request(() => api.GET('/v1/events/hosting', { params: { query: { cursor, limit: PAGE } } })),
    ),
    enabled,
  });

export const useEvent = (eventId: string) =>
  useQuery({ queryKey: ['events', 'detail', eventId], queryFn: () => fetchEvent(eventId) });

/** Areas of my city with events coming up, busiest first. */
export const useAreas = () =>
  useQuery({
    queryKey: ['events', 'areas'],
    queryFn: () => request(() => api.GET('/v1/events/areas')),
  });

export const useTopHosts = () =>
  useQuery({
    queryKey: ['events', 'top-hosts'],
    queryFn: () => request(() => api.GET('/v1/events/top-hosts')),
  });

export const useAttendees = (
  eventId: string,
  status: 'requested' | 'payment_pending' | 'confirmed',
) =>
  useInfiniteQuery(
    pagedQuery(['events', 'attendees', eventId, status], (cursor) =>
      request(() =>
        api.GET('/v1/events/{eventId}/attendees', {
          params: { path: { eventId }, query: { status, cursor, limit: PAGE } },
        }),
      ),
    ),
  );

export const usePaymentInstructions = () =>
  useQuery({
    queryKey: ['payments', 'instructions'],
    queryFn: () => request(() => api.GET('/v1/payments/instructions')),
  });

export const usePayoutAccount = () =>
  useQuery({
    queryKey: ['payments', 'payout-account'],
    queryFn: () => request(() => api.GET('/v1/me/payout-account')),
  });

export const useEarnings = () =>
  useQuery({
    queryKey: ['payments', 'earnings'],
    queryFn: () => request(() => api.GET('/v1/me/earnings')),
  });

/** After any change to an event or a seat, event lists and pages are read again. */
/** `inFeed`: the change also shows among the posts (a picture from an event is one). */
function useEventMutation<V, R>(call: (variables: V) => Promise<R>, inFeed = false) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: call,
    onSettled: () => {
      void client.invalidateQueries({ queryKey: ['events'] });
      void client.invalidateQueries({ queryKey: ['notifications'] });
      if (inFeed) void client.invalidateQueries({ queryKey: ['posts', 'feed'] });
    },
  });
}

const uploadCover = (file: Picture) =>
  uploadPicture(file, (body) => request(() => api.POST('/v1/events/cover-upload-url', { body })));

export const useCreateEvent = () =>
  useEventMutation(async (draft: EventDraft) => {
    // A copied event keeps the earlier picture unless a new one was chosen.
    const coverKey = draft.cover ? await uploadCover(draft.cover) : undefined;
    return request(() => api.POST('/v1/events', { body: toRequest(draft, coverKey) }));
  });

export const useUpdateEvent = (eventId: string) =>
  useEventMutation(async (v: { changes: ReturnType<typeof changesTo>; cover: Picture | null }) => {
    const coverKey = v.cover ? await uploadCover(v.cover) : undefined;
    return request(() =>
      api.PATCH('/v1/events/{eventId}', {
        params: { path: { eventId } },
        body: { ...v.changes, coverKey },
      }),
    );
  });

export const useInvite = (eventId: string) =>
  useMutation({
    mutationFn: (userIds: string[]) =>
      request(() =>
        api.POST('/v1/events/{eventId}/invites', {
          params: { path: { eventId } },
          body: { userIds },
        }),
      ),
  });

const fetchWall = (eventId: string, cursor?: string) =>
  request(() =>
    api.GET('/v1/events/{eventId}/photos', {
      params: { path: { eventId }, query: { cursor, limit: PAGE } },
    }),
  );
export type EventPhoto = Awaited<ReturnType<typeof fetchWall>>['items'][number];

export const useEventPhotos = (eventId: string) =>
  useInfiniteQuery(pagedQuery(['events', 'photos', eventId], (c) => fetchWall(eventId, c)));

export const useCirclePhotos = (circleId: string) =>
  useInfiniteQuery(
    pagedQuery(['events', 'circle-photos', circleId], (cursor) =>
      request(() =>
        api.GET('/v1/events/circle/{circleId}/photos', {
          params: { path: { circleId }, query: { cursor, limit: PAGE } },
        }),
      ),
    ),
  );

export const useAddPhoto = () =>
  useEventMutation(async (v: { eventId: string; picture: Picture }) => {
    const key = await uploadPicture(v.picture, (body) =>
      request(() => api.POST('/v1/events/photo-upload-url', { body })),
    );
    return request(() =>
      api.POST('/v1/events/{eventId}/photos', {
        params: { path: { eventId: v.eventId } },
        body: { key },
      }),
    );
  }, true);

export const useRemovePhoto = () =>
  useEventMutation(
    (v: { eventId: string; photoId: string }) =>
      request(() => api.DELETE('/v1/events/{eventId}/photos/{photoId}', { params: { path: v } })),
    true,
  );

export const useRegister = (eventId: string) =>
  useEventMutation((ticketTypeId: string | undefined) =>
    request(() =>
      api.POST('/v1/events/{eventId}/registration', {
        params: { path: { eventId } },
        body: { ticketTypeId },
      }),
    ),
  );

export const useLeaveEvent = (eventId: string) =>
  useEventMutation(() =>
    request(() =>
      api.DELETE('/v1/events/{eventId}/registration', { params: { path: { eventId } } }),
    ),
  );

export const useCancelEvent = (eventId: string) =>
  useEventMutation(() =>
    request(() => api.DELETE('/v1/events/{eventId}', { params: { path: { eventId } } })),
  );

export const useDecideAttendee = (eventId: string) =>
  useEventMutation((v: { registrationId: string; decision: 'accept' | 'decline' }) =>
    request(() =>
      api.POST('/v1/events/{eventId}/attendees/{registrationId}', {
        params: { path: { eventId, registrationId: v.registrationId } },
        body: { decision: v.decision },
      }),
    ),
  );

export const useAnswerCoHost = (eventId: string) =>
  useEventMutation((decision: 'accept' | 'decline') =>
    request(() =>
      api.POST('/v1/events/{eventId}/co-host', {
        params: { path: { eventId } },
        body: { decision },
      }),
    ),
  );

export const useSendReceipt = (eventId: string) =>
  useEventMutation(async (v: { reference: string; proof: Picture }) => {
    const proofKey = await uploadPicture(v.proof, (body) =>
      request(() => api.POST('/v1/payments/proof-upload-url', { body })),
    );
    return request(() =>
      api.POST('/v1/events/{eventId}/payment', {
        params: { path: { eventId } },
        body: { reference: v.reference.trim(), proofKey },
      }),
    );
  });

/** Tickets I paid for and can still ask money back for. */
export const useRefundable = () =>
  useQuery({
    queryKey: ['events', 'refundable'],
    queryFn: () => request(() => api.GET('/v1/payments/refundable')),
  });

export const useAskRefund = (eventId: string) =>
  useEventMutation((v: { reason: string; accountDetails: string }) =>
    request(() =>
      api.POST('/v1/events/{eventId}/refund', { params: { path: { eventId } }, body: v }),
    ),
  );

const fetchReviews = (eventId: string, cursor?: string) =>
  request(() =>
    api.GET('/v1/events/{eventId}/reviews', {
      params: { path: { eventId }, query: { cursor, limit: PAGE } },
    }),
  );
export type EventReview = Awaited<ReturnType<typeof fetchReviews>>['items'][number];

export const useEventReviews = (eventId: string) =>
  useInfiniteQuery(pagedQuery(['events', 'reviews', eventId], (c) => fetchReviews(eventId, c)));

export const useRate = (eventId: string) =>
  useEventMutation((body: { rating: number; body?: string }) =>
    request(() => api.POST('/v1/events/{eventId}/review', { params: { path: { eventId } }, body })),
  );

export const reportReview = (eventId: string, reviewId: string, reason: ReportReason) =>
  request(() =>
    api.POST('/v1/events/{eventId}/reviews/{reviewId}/report', {
      params: { path: { eventId, reviewId } },
      body: { reason },
    }),
  );

export function useSavePayoutAccount() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (body: { provider: string; accountTitle: string; accountNumber: string }) =>
      request(() => api.PUT('/v1/me/payout-account', { body })),
    onSuccess: (data) => client.setQueryData(['payments', 'payout-account'], data),
  });
}

export const reportEvent = (eventId: string, reason: ReportReason) =>
  request(() =>
    api.POST('/v1/events/{eventId}/report', {
      params: { path: { eventId } },
      body: { reason },
    }),
  );
