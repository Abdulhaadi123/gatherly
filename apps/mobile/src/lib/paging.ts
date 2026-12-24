import type { InfiniteData, QueryCache } from '@tanstack/react-query';

/** Asking for a list again means every page that was loaded, one after the other. */
const LONG = 3;
const OLD_MS = 60 * 60_000;

interface Loaded {
  state: { data?: { pages: unknown[] }; dataUpdatedAt: number };
}
/** Coming back to the app refreshes what is on the screen, but a long list only when it is really old. */
export const refreshOnReturn = ({ state }: Loaded): boolean =>
  (state.data?.pages.length ?? 0) < LONG || Date.now() - state.dataUpdatedAt > OLD_MS;

const isPaged = (data: unknown): data is InfiniteData<unknown> =>
  typeof data === 'object' && data !== null && 'pages' in data && 'pageParams' in data;

/**
 * A list that is not on any screen keeps its first page: whoever opens it again starts at the top, one
 * request brings it up to date instead of ten, and the phone need not remember the rest.
 */
export function forgetLongLists(cache: QueryCache): () => void {
  return cache.subscribe(({ type, query }) => {
    if (type !== 'observerRemoved' || query.getObserversCount() > 0) return;
    const { data } = query.state;
    if (!isPaged(data) || data.pages.length < 2) return;
    query.setState({
      ...query.state,
      data: { pages: data.pages.slice(0, 1), pageParams: data.pageParams.slice(0, 1) },
    });
  });
}

/**
 * Options for `useInfiniteQuery` over the API's cursor pages ({ items, nextCursor }).
 * Usage: `useInfiniteQuery(pagedQuery(['connections'], (cursor) => fetchConnections(cursor)))`.
 */
export function pagedQuery<T extends { nextCursor: string | null }>(
  queryKey: readonly unknown[],
  fetchPage: (cursor: string | undefined) => Promise<T>,
) {
  return {
    queryKey,
    queryFn: ({ pageParam }: { pageParam: string | undefined }) => fetchPage(pageParam),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last: T) => last.nextCursor ?? undefined,
    refetchOnWindowFocus: refreshOnReturn,
  };
}

/**
 * How many screens of a list full of pictures stay drawn, counting the one in sight. The usual 21 is
 * thirty large photos in the memory of a phone that may not have much.
 */
export const PICTURE_WINDOW = 9;

/** Flattens loaded pages into one list for a FlatList. */
export function flattenPages<I>(data: { pages: { items: I[] }[] } | undefined): I[] {
  return data?.pages.flatMap((page) => page.items) ?? [];
}
