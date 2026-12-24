import { useMutation, useQueryClient } from '@tanstack/react-query';
import { i18n } from '@/i18n';
import { api, request } from '@/lib/api';
import { pagedQuery } from '@/lib/paging';
import { useInfiniteQuery, useQuery } from '@/lib/query';
import { sayError } from '@/lib/say';

const PAGE = 20;
const lang = () => (i18n.language === 'ar' ? ('ar' as const) : ('en' as const));

// ── Types from the contract ──────────────────────────────────────────────────────────
export const fetchPublicProfile = (id: string) =>
  request(() => api.GET('/v1/users/{id}', { params: { path: { id }, query: { lang: lang() } } }));
export type PublicProfile = Awaited<ReturnType<typeof fetchPublicProfile>>;
export type Relationship = PublicProfile['relationship'];

const fetchFriends = (cursor?: string) =>
  request(() => api.GET('/v1/connections', { params: { query: { cursor, limit: PAGE } } }));
export type ConnectionItem = Awaited<ReturnType<typeof fetchFriends>>['items'][number];

// ── Friend code ──────────────────────────────────────────────────────────────────────
export const useMyFriendCode = () =>
  useQuery({
    queryKey: ['friend-code'],
    queryFn: () => request(() => api.POST('/v1/me/friend-code')),
    staleTime: 60 * 60_000,
  });

/** Call when the code is copied or shared: it then works for three days from that moment. */
export function useRenewFriendCode() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: () => request(() => api.POST('/v1/me/friend-code/renew')),
    onSuccess: (data) => client.setQueryData(['friend-code'], data),
  });
}

export const lookupFriendCode = (code: string) =>
  request(() => api.POST('/v1/friends/lookup', { body: { code } }));

// ── Lists ────────────────────────────────────────────────────────────────────────────
export const useFriends = () =>
  useInfiniteQuery(pagedQuery(['connections', 'friends'], fetchFriends));
export const useIncomingRequests = () =>
  useInfiniteQuery(
    pagedQuery(['connections', 'incoming'], (cursor) =>
      request(() =>
        api.GET('/v1/connections/requests', { params: { query: { cursor, limit: PAGE } } }),
      ),
    ),
  );
export const useSentRequests = () =>
  useInfiniteQuery(
    pagedQuery(['connections', 'sent'], (cursor) =>
      request(() =>
        api.GET('/v1/connections/sent', { params: { query: { cursor, limit: PAGE } } }),
      ),
    ),
  );
export const useBlocked = () =>
  useInfiniteQuery(
    pagedQuery(['blocked'], (cursor) =>
      request(() => api.GET('/v1/me/blocked', { params: { query: { cursor, limit: PAGE } } })),
    ),
  );

export function usePublicProfile(id: string, enabled = true) {
  return useQuery({ queryKey: ['user', id], queryFn: () => fetchPublicProfile(id), enabled });
}

// ── Actions ──────────────────────────────────────────────────────────────────────────
/** After any social change, every list and the affected profile is refetched. A failure is said aloud. */
function useSocialMutation<V>(call: (variables: V) => Promise<unknown>) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: call,
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['connections'] });
      void queryClient.invalidateQueries({ queryKey: ['blocked'] });
      void queryClient.invalidateQueries({ queryKey: ['user'] });
      void queryClient.invalidateQueries({ queryKey: ['notifications'] });
    },
    onError: (e) => {
      sayError(e);
      // Usually the other side was quicker (answered, took it back): show how things stand.
      void queryClient.invalidateQueries({ queryKey: ['connections'] });
      void queryClient.invalidateQueries({ queryKey: ['user'] });
    },
  });
}

export const useConnect = () =>
  useSocialMutation((userId: string) =>
    request(() => api.POST('/v1/connections', { body: { userId } })),
  );
export const useRespond = () =>
  useSocialMutation((v: { id: string; action: 'accept' | 'decline' }) =>
    request(() =>
      api.POST('/v1/connections/{id}/respond', {
        params: { path: { id: v.id } },
        body: { action: v.action },
      }),
    ),
  );
export const useRemoveConnection = () =>
  useSocialMutation((id: string) =>
    request(() => api.DELETE('/v1/connections/{id}', { params: { path: { id } } })),
  );
export const useBlock = () =>
  useSocialMutation((id: string) =>
    request(() => api.PUT('/v1/users/{id}/block', { params: { path: { id } } })),
  );
export const useUnblock = () =>
  useSocialMutation((id: string) =>
    request(() => api.DELETE('/v1/users/{id}/block', { params: { path: { id } } })),
  );

export type ReportReason =
  'spam' | 'harassment' | 'fake_profile' | 'inappropriate_photos' | 'underage' | 'scam' | 'other';
export const REPORT_REASONS: ReportReason[] = [
  'spam',
  'harassment',
  'fake_profile',
  'inappropriate_photos',
  'underage',
  'scam',
  'other',
];
export const reportUser = (id: string, reason: ReportReason, details?: string) =>
  request(() =>
    api.POST('/v1/users/{id}/report', { params: { path: { id } }, body: { reason, details } }),
  );

/** The circles and events my friends joined this week. */
export const useFriendActivity = () =>
  useQuery({
    queryKey: ['friends', 'activity'],
    queryFn: () => request(() => api.GET('/v1/friends/activity')),
  });
