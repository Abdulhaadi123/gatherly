import { z, type ZodType } from 'zod';

/**
 * Cursor (keyset) pagination. Ids are UUID v7, which sort in creation order, so
 * "the id of the last item I have" is a complete, index-only cursor: no OFFSET,
 * cost stays flat on page 1 and page 10,000.
 */
export const cursorQuerySchema = z.object({
  cursor: z.uuid().optional().describe('Opaque cursor from the previous page'),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});
export type CursorQuery = z.infer<typeof cursorQuerySchema>;

export interface Page<T> {
  items: T[];
  /** Pass as `cursor` to get the next page; null when there is no more. */
  nextCursor: string | null;
}

/** Newest first. Pass a different order when an index is built for it (always end with the id as tie-breaker). */
type OrderBy = Array<Record<string, 'asc' | 'desc'>>;

/** Prisma arguments for keyset paging. Fetches one extra row to detect "has more". */
export function cursorArgs({ cursor, limit }: CursorQuery, orderBy: OrderBy = [{ id: 'desc' }]) {
  return {
    take: limit + 1,
    orderBy,
    ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
  };
}

/** Turns the (limit + 1) rows fetched with `cursorArgs` into a page. */
export function toPage<T extends { id: string }, R = T>(
  rows: T[],
  limit: number,
  map: (row: T) => R = (row) => row as unknown as R,
): Page<R> {
  const hasMore = rows.length > limit;
  const slice = hasMore ? rows.slice(0, limit) : rows;
  return {
    items: slice.map(map),
    nextCursor: hasMore ? (slice.at(-1)?.id ?? null) : null,
  };
}

/** Response schema for a page of `item`s, for OpenAPI. */
export const pageSchema = <T extends ZodType>(item: T) =>
  z.object({ items: z.array(item), nextCursor: z.string().nullable() });
