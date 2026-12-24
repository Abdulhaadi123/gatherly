import { type QueryClient, useMutation, useQueryClient } from '@tanstack/react-query';
import { api, request } from '@/lib/api';
import { Paced } from '@/lib/paced';
import { pagedQuery } from '@/lib/paging';
import { useInfiniteQuery, useQuery } from '@/lib/query';
import { SELDOM_MS } from '@/lib/query-client';

const fetchPage = (cursor?: string) =>
  request(() => api.GET('/v1/notifications', { params: { query: { cursor, limit: 25 } } }));
export type NotificationItem = Awaited<ReturnType<typeof fetchPage>>['items'][number];

const bell = new Paced<QueryClient>((client) => {
  void client.invalidateQueries({ queryKey: ['notifications'] });
  // An event page on screen that waits for an answer: this may be the answer.
  void client.invalidateQueries({
    queryKey: ['events', 'detail'],
    predicate: ({ state }) =>
      WAITING.has((state.data as { myStatus?: string } | undefined)?.myStatus ?? ''),
  });
});
const WAITING = new Set(['requested', 'payment_pending']);
/** Something new behind the bell: read again, once for a burst of news. */
export const refreshBell = (client: QueryClient) => bell.push(client, 1000);

// The live connection says when there is more, also after the app was away: no asking on return.
export const useNotifications = () =>
  useInfiniteQuery({ ...pagedQuery(['notifications'], fetchPage), refetchOnWindowFocus: false });

/** The number on the bell. The socket says when it changes; asking now and then covers the rest. */
export function useUnreadCount(enabled = true) {
  return useQuery({
    queryKey: ['notifications', 'unread'],
    queryFn: () => request(() => api.GET('/v1/notifications/unread-count')),
    refetchInterval: SELDOM_MS,
    refetchOnWindowFocus: false,
    enabled,
  });
}

export function useMarkRead() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: { ids: string[] } | { all: true }) =>
      request(() => api.POST('/v1/notifications/read', { body: input })),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['notifications'] }),
  });
}
