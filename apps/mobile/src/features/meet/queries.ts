import { type QueryClient, useMutation, useQueryClient } from '@tanstack/react-query';
import { i18n } from '@/i18n';
import { api, request } from '@/lib/api';
import { pagedQuery } from '@/lib/paging';
import { useInfiniteQuery, useQuery } from '@/lib/query';

const PAGE = 20;
const lang = () => (i18n.language === 'ar' ? ('ar' as const) : ('en' as const));

// ── Types from the contract ──────────────────────────────────────────────────────────
const fetchStatus = () => request(() => api.GET('/v1/meet'));
export type MeetStatus = Awaited<ReturnType<typeof fetchStatus>>;

const fetchDeck = () =>
  request(() => api.GET('/v1/meet/deck', { params: { query: { lang: lang(), limit: 10 } } }));
export type MeetPerson = Awaited<ReturnType<typeof fetchDeck>>['items'][number];

// ── Reading ──────────────────────────────────────────────────────────────────────────
export const useMeetStatus = () =>
  useQuery({ queryKey: ['meet', 'status'], queryFn: fetchStatus, staleTime: 30_000 });

export const useMeetDeck = () =>
  useQuery({ queryKey: ['meet', 'deck'], queryFn: fetchDeck, staleTime: 60_000 });

export const useMeetPreview = () =>
  useQuery({
    queryKey: ['meet', 'preview'],
    queryFn: () =>
      request(() => api.GET('/v1/meet/preview', { params: { query: { lang: lang() } } })),
  });

const people = (path: '/v1/meet/liked-you' | '/v1/meet/viewers', key: string) =>
  pagedQuery(['meet', key], (cursor) =>
    request(() => api.GET(path, { params: { query: { cursor, limit: PAGE } } })),
  );

export const useLikedYou = () => useInfiniteQuery(people('/v1/meet/liked-you', 'liked'));
export const useViewers = () => useInfiniteQuery(people('/v1/meet/viewers', 'viewers'));

// ── Doing ────────────────────────────────────────────────────────────────────────────
/**
 * Somebody answered from anywhere (the deck, Liked you, a message) leaves the cached deck too.
 * An emptied batch asks the server for the next one.
 */
function forget(client: QueryClient, id: string) {
  const deck = client.setQueryData<Awaited<ReturnType<typeof fetchDeck>>>(
    ['meet', 'deck'],
    (old) => old && { ...old, items: old.items.filter((person) => person.id !== id) },
  );
  if (deck?.items.length === 0) void client.invalidateQueries({ queryKey: ['meet', 'deck'] });
}

export function useSwipe() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (body: { targetId: string; direction: 'like' | 'pass' }) =>
      request(() => api.POST('/v1/meet/swipes', { body })),
    onSuccess: (result, { targetId }) => {
      forget(client, targetId);
      void client.invalidateQueries({ queryKey: ['meet', 'status'] });
      void client.invalidateQueries({ queryKey: ['meet', 'liked'] });
      if (!result.matched) return;
      void client.invalidateQueries({ queryKey: ['chats'] });
      void client.invalidateQueries({ queryKey: ['connections'] });
    },
  });
}

export function useStartBoost() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (body: {
      audience: 'everyone' | 'women' | 'men';
      minAge?: number;
      maxAge?: number;
    }) => request(() => api.POST('/v1/meet/boost', { body })),
    onSuccess: () => client.invalidateQueries({ queryKey: ['meet', 'status'] }),
  });
}

/** Premium: a first message to someone who has not matched. */
export function useMeetMessage() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (body: { targetId: string; body: string }) =>
      request(() => api.POST('/v1/meet/messages', { body })),
    onSuccess: (_, { targetId }) => {
      forget(client, targetId);
      void client.invalidateQueries({ queryKey: ['meet', 'status'] });
      void client.invalidateQueries({ queryKey: ['chats'] });
    },
  });
}

export const useTravelCities = (enabled: boolean) =>
  useQuery({
    queryKey: ['meet', 'cities'],
    queryFn: () =>
      request(() => api.GET('/v1/meet/travel/cities', { params: { query: { lang: lang() } } })),
    enabled,
    staleTime: 600_000,
  });

/** Go to another city, or home with null. The deck changes with it. */
export function useTravel() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (cityId: string | null) =>
      request(() => api.PUT('/v1/meet/travel', { body: { cityId } })),
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: ['meet', 'status'] });
      void client.invalidateQueries({ queryKey: ['meet', 'deck'] });
    },
  });
}

export const sendLocation = (body: { latitude: number; longitude: number }) =>
  request(() => api.PUT('/v1/meet/location', { body }));
