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
  };
}

/** Flattens loaded pages into one list for a FlatList. */
export function flattenPages<I>(data: { pages: { items: I[] }[] } | undefined): I[] {
  return data?.pages.flatMap((page) => page.items) ?? [];
}
