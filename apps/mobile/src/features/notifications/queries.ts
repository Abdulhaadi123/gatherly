import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, request } from '@/lib/api';
import { pagedQuery } from '@/lib/paging';

const fetchPage = (cursor?: string) =>
  request(() => api.GET('/v1/notifications', { params: { query: { cursor, limit: 25 } } }));
export type NotificationItem = Awaited<ReturnType<typeof fetchPage>>['items'][number];

export const useNotifications = () => useInfiniteQuery(pagedQuery(['notifications'], fetchPage));

/** The number on the bell. Light query, refreshed every minute while the app is open. */
export function useUnreadCount(enabled = true) {
  return useQuery({
    queryKey: ['notifications', 'unread'],
    queryFn: () => request(() => api.GET('/v1/notifications/unread-count')),
    refetchInterval: 60_000,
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

/**
 * Where tapping a notification goes. The server sends { route } in `data`; only routes we know are
 * followed, so a malformed or hostile value can never navigate somewhere unexpected.
 */
const SAFE_ROUTES = [
  /^\/home$/,
  /^\/profile(\/edit)?$/,
  /^\/connections(\/requests)?$/,
  /^\/users\/[0-9a-f-]{36}$/,
  /^\/circles\/(mine|[0-9a-f-]{36})$/,
  /^\/(posts|plans|events|chats)\/[0-9a-f-]{36}$/,
];
export function routeFromNotification(data: Record<string, unknown> | null): string | null {
  const route = data?.route;
  return typeof route === 'string' && SAFE_ROUTES.some((pattern) => pattern.test(route))
    ? route
    : null;
}

export type NotificationTag =
  'circle' | 'plan' | 'post' | 'event' | 'chat' | 'connection' | 'account';

/** The small label on a notification that says what it is about. */
export function tagOfNotification(type: string): NotificationTag {
  if (type.startsWith('circle_')) return 'circle';
  if (type.startsWith('plan_') || type === 'friend_plan') return 'plan';
  if (type.startsWith('post_')) return 'post';
  if (type.startsWith('event_')) return 'event';
  if (type.startsWith('chat_')) return 'chat';
  if (type.startsWith('connection_')) return 'connection';
  return 'account';
}
