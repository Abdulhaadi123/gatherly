import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api, request } from '@/lib/api';
import { pagedQuery } from '@/lib/paging';
import { useInfiniteQuery } from '@/lib/query';

const PAGE = 25;

const fetchPeople = (eventId: string, cursor?: string) =>
  request(() =>
    api.GET('/v1/events/{eventId}/compliments', {
      params: { path: { eventId }, query: { cursor, limit: PAGE } },
    }),
  );
export type Guest = Awaited<ReturnType<typeof fetchPeople>>['items'][number];
export type ComplimentKind = NonNullable<Guest['given']>;

const fetchMine = (cursor?: string) =>
  request(() => api.GET('/v1/me/compliments', { params: { query: { cursor, limit: PAGE } } }));
export type Compliment = Awaited<ReturnType<typeof fetchMine>>['items'][number];

/** Who was at the event with me, and what I already said to each. */
export const useEventPeople = (eventId: string) =>
  useInfiniteQuery(
    pagedQuery(['compliments', 'event', eventId], (cursor) => fetchPeople(eventId, cursor)),
  );

/** What people said to me. */
export const useMyCompliments = () =>
  useInfiniteQuery(pagedQuery(['compliments', 'mine'], fetchMine));

export function useCompliment(eventId: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (body: { userId: string; kind: ComplimentKind }) =>
      request(() =>
        api.POST('/v1/events/{eventId}/compliments', { params: { path: { eventId } }, body }),
      ),
    onSettled: () => void client.invalidateQueries({ queryKey: ['compliments', 'event', eventId] }),
  });
}
