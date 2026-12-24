import { InfiniteQueryObserver } from '@tanstack/react-query';
import { describe, expect, it } from 'vitest';
import { flattenPages, pagedQuery, refreshOnReturn } from './paging';
import { createQueryClient } from './query-client';

/** Pages 1, 2, 3 ... of one item each, without an end. */
function endless() {
  const asked: string[] = [];
  const options = pagedQuery(['list'], async (cursor) => {
    asked.push(cursor ?? '1');
    return { items: [cursor ?? '1'], nextCursor: String(Number(cursor ?? 1) + 1) };
  });
  const client = createQueryClient();
  const open = () => {
    const observer = new InfiniteQueryObserver(client, options);
    return { observer, close: observer.subscribe(() => undefined) };
  };
  const shown = () => flattenPages(client.getQueryData<never>(['list']));
  return { asked, client, open, shown };
}

describe('long lists', () => {
  it('keep their first page when they leave the screen, and cost one request to refresh', async () => {
    const { asked, client, open, shown } = endless();
    const first = open();
    await first.observer.refetch();
    await first.observer.fetchNextPage();
    await first.observer.fetchNextPage();
    expect(shown()).toEqual(['1', '2', '3']);
    const { dataUpdatedAt } = client.getQueryState(['list'])!;

    first.close();
    expect(shown()).toEqual(['1']);
    // Still as old as it was.
    expect(client.getQueryState(['list'])?.dataUpdatedAt).toBe(dataUpdatedAt);

    asked.length = 0;
    const second = open();
    await second.observer.refetch();
    expect(asked).toEqual(['1']);
    await second.observer.fetchNextPage();
    expect(shown()).toEqual(['1', '2']);
    second.close();
    client.clear();
  });

  it('stay whole while another screen shows them too', async () => {
    const { client, open, shown } = endless();
    const [below, above] = [open(), open()];
    await below.observer.refetch();
    await below.observer.fetchNextPage();
    above.close();
    expect(shown()).toEqual(['1', '2']);
    below.close();
    client.clear();
  });

  it('are not asked for again each time the app comes back', () => {
    const loaded = (pages: number, minutesAgo: number) => ({
      state: { data: { pages: Array(pages) }, dataUpdatedAt: Date.now() - minutesAgo * 60_000 },
    });
    expect(refreshOnReturn(loaded(1, 2))).toBe(true);
    expect(refreshOnReturn(loaded(8, 2))).toBe(false);
    expect(refreshOnReturn(loaded(8, 90))).toBe(true);
    expect(refreshOnReturn({ state: { dataUpdatedAt: 0 } })).toBe(true);
  });
});
