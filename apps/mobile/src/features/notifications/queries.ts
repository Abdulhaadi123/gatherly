import {
  type QueryClient,
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import { api, request } from '@/lib/api';
import { Paced } from '@/lib/paced';
import { pagedQuery } from '@/lib/paging';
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

export const useNotifications = () => useInfiniteQuery(pagedQuery(['notifications'], fetchPage));

/** The number on the bell. The socket says when it changes; asking now and then covers the rest. */
export function useUnreadCount(enabled = true) {
  return useQuery({
    queryKey: ['notifications', 'unread'],
    queryFn: () => request(() => api.GET('/v1/notifications/unread-count')),
    refetchInterval: SELDOM_MS,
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

export type NotificationTag =
  'circle' | 'plan' | 'post' | 'event' | 'chat' | 'thrift' | 'news' | 'connection' | 'account';

/** The small label on a notification that says what it is about. */
export function tagOfNotification(type: string): NotificationTag {
  if (type.startsWith('circle_')) return 'circle';
  if (type.startsWith('plan_') || type === 'friend_plan') return 'plan';
  if (type.startsWith('post_')) return 'post';
  if (type.startsWith('event_')) return 'event';
  if (/^(chat|call|game)_/.test(type)) return 'chat';
  if (type.startsWith('listing_')) return 'thrift';
  if (type === 'weekly_recap' || type === 'campaign') return 'news';
  if (type.startsWith('connection_') || type.startsWith('meet_')) return 'connection';
  return 'account';
}

/** Good news is green, words from the team are quiet, everything else has the app's own colour. */
export function toneOfNotification(type: string, tag: NotificationTag): 'usual' | 'good' | 'quiet' {
  if (/(_approved|_accepted|_verified|_confirmed)$/.test(type) || type === 'meet_match')
    return 'good';
  return tag === 'account' || tag === 'news' ? 'quiet' : 'usual';
}
