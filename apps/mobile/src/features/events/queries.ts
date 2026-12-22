import { ApiError } from '@gatherly/api-client';
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { ReportReason } from '@/features/friends/queries';
import {
  normalizeImageType,
  type PickedFile,
  sendToStorage,
  type UploadTicket,
} from '@/features/profile/upload';
import { api, request } from '@/lib/api';
import { pagedQuery } from '@/lib/paging';
import { type changesTo, type EventCategory, type EventDraft, toRequest } from './logic';

const PAGE = 20;
type Picture = PickedFile & { sizeBytes: number };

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
function useEventMutation<V, R>(call: (variables: V) => Promise<R>) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: call,
    onSettled: () => {
      void client.invalidateQueries({ queryKey: ['events'] });
      void client.invalidateQueries({ queryKey: ['notifications'] });
    },
  });
}

type ContentType = 'image/jpeg' | 'image/png' | 'image/webp';

/** The two-step upload: ask for a signed slot, then send the picture straight to storage. */
async function upload(
  ticketFor: (body: {
    contentType: ContentType;
    sizeBytes: number;
  }) => Promise<UploadTicket & { key: string }>,
  file: Picture,
): Promise<string> {
  const contentType = normalizeImageType(file.mimeType, file.uri);
  if (!contentType)
    throw new ApiError(400, 'unsupported_image', 'Use a JPEG, PNG or WebP picture.');
  const ticket = await ticketFor({ contentType, sizeBytes: file.sizeBytes });
  await sendToStorage(ticket, file, contentType);
  return ticket.key;
}

const uploadCover = (file: Picture) =>
  upload((body) => request(() => api.POST('/v1/events/cover-upload-url', { body })), file);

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
    const key = await upload(
      (body) => request(() => api.POST('/v1/events/photo-upload-url', { body })),
      v.picture,
    );
    return request(() =>
      api.POST('/v1/events/{eventId}/photos', {
        params: { path: { eventId: v.eventId } },
        body: { key },
      }),
    );
  });

export const useRemovePhoto = () =>
  useEventMutation((v: { eventId: string; photoId: string }) =>
    request(() => api.DELETE('/v1/events/{eventId}/photos/{photoId}', { params: { path: v } })),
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
    const proofKey = await upload(
      (body) => request(() => api.POST('/v1/payments/proof-upload-url', { body })),
      v.proof,
    );
    return request(() =>
      api.POST('/v1/events/{eventId}/payment', {
        params: { path: { eventId } },
        body: { reference: v.reference.trim(), proofKey },
      }),
    );
  });

export const useAskRefund = (eventId: string) =>
  useEventMutation((v: { reason: string; accountDetails: string }) =>
    request(() =>
      api.POST('/v1/events/{eventId}/refund', { params: { path: { eventId } }, body: v }),
    ),
  );

export const useRateHost = (eventId: string) =>
  useEventMutation((rating: number) =>
    request(() =>
      api.POST('/v1/events/{eventId}/review', { params: { path: { eventId } }, body: { rating } }),
    ),
  );

export function useSavePayoutAccount() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (body: {
      method: 'BANK' | 'WALLET';
      accountTitle: string;
      accountNumber: string;
    }) => request(() => api.PUT('/v1/me/payout-account', { body })),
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
