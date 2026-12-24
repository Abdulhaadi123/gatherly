import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api, request } from '@/lib/api';
import { pagedQuery } from '@/lib/paging';
import { useInfiniteQuery, useQuery } from '@/lib/query';

const PAGE = 20;

export type SavedKind = 'circle' | 'plan' | 'person' | 'event';

const stateKey = (kind: SavedKind, targetId: string) => ['saved', 'state', kind, targetId] as const;

export const useSavedState = (kind: SavedKind, targetId: string) =>
  useQuery({
    queryKey: stateKey(kind, targetId),
    queryFn: () =>
      request(() =>
        api.GET('/v1/saved/{kind}/{targetId}', { params: { path: { kind, targetId } } }),
      ),
  });

/** Save or remove. The bookmark changes at once and is put back if the server says no. */
export function useToggleSaved(kind: SavedKind, targetId: string) {
  const client = useQueryClient();
  const key = stateKey(kind, targetId);
  return useMutation({
    mutationFn: (saved: boolean) => {
      const params = { params: { path: { kind, targetId } } };
      return saved
        ? request(() => api.PUT('/v1/saved/{kind}/{targetId}', params))
        : request(() => api.DELETE('/v1/saved/{kind}/{targetId}', params));
    },
    onMutate: (saved) => client.setQueryData(key, { saved }),
    onError: (_error, saved) => client.setQueryData(key, { saved: !saved }),
    onSettled: () => void client.invalidateQueries({ queryKey: ['saved', 'list'] }),
  });
}

export const useSavedCircles = () =>
  useInfiniteQuery(
    pagedQuery(['saved', 'list', 'circles'], (cursor) =>
      request(() => api.GET('/v1/saved/circles', { params: { query: { cursor, limit: PAGE } } })),
    ),
  );

export const useSavedPlans = () =>
  useInfiniteQuery(
    pagedQuery(['saved', 'list', 'plans'], (cursor) =>
      request(() => api.GET('/v1/saved/plans', { params: { query: { cursor, limit: PAGE } } })),
    ),
  );

export const useSavedEvents = () =>
  useInfiniteQuery(
    pagedQuery(['saved', 'list', 'events'], (cursor) =>
      request(() => api.GET('/v1/saved/events', { params: { query: { cursor, limit: PAGE } } })),
    ),
  );

export const useSavedPeople = () =>
  useInfiniteQuery(
    pagedQuery(['saved', 'list', 'people'], (cursor) =>
      request(() => api.GET('/v1/saved/people', { params: { query: { cursor, limit: PAGE } } })),
    ),
  );

/** How many things are bookmarked, for the top of the Saved screen. */
export const useSavedSummary = () =>
  useQuery({
    queryKey: ['saved', 'summary'],
    queryFn: () => request(() => api.GET('/v1/saved/summary')),
  });
