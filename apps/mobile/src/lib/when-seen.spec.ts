import { QueryClient, QueryObserver, focusManager } from '@tanstack/react-query';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { isSeen } from './when-seen';

function screen(focused: boolean) {
  const listeners = new Set<() => void>();
  return {
    focused,
    listeners,
    isFocused() {
      return this.focused;
    },
    addListener: (_: 'focus', listener: () => void) => {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    show() {
      this.focused = true;
      [...listeners].forEach((listener) => listener());
    },
  };
}

function shownOn(client: QueryClient, on: ReturnType<typeof screen>, key: string) {
  const queryFn = vi.fn(async () => key);
  const observer = new QueryObserver(client, {
    queryKey: [key],
    queryFn,
    refetchOnWindowFocus: (query) => isSeen(on, query),
  });
  return { queryFn, close: observer.subscribe(() => undefined) };
}
const comeBack = () => {
  focusManager.setFocused(false);
  focusManager.setFocused(true);
};
const settled = () => new Promise((done) => setTimeout(done, 5));

describe('coming back to the app', () => {
  afterEach(() => focusManager.setFocused(undefined));

  it('refreshes the screen in front now, and one behind it when it is shown, once', async () => {
    const client = new QueryClient();
    client.mount();
    const [front, behind] = [screen(true), screen(false)];
    const a = shownOn(client, front, 'a');
    const b = shownOn(client, behind, 'b');
    const c = shownOn(client, behind, 'c');
    await settled();

    comeBack();
    await settled();
    comeBack();
    await settled();
    expect(a.queryFn).toHaveBeenCalledTimes(3);
    expect(b.queryFn).toHaveBeenCalledTimes(1);
    expect(behind.listeners.size).toBe(1);

    behind.show();
    await settled();
    expect([b, c].map((q) => q.queryFn.mock.calls.length)).toEqual([2, 2]);
    // Going there again without having left the app costs nothing.
    behind.show();
    await settled();
    expect(b.queryFn).toHaveBeenCalledTimes(2);

    [a, b, c].forEach((q) => q.close());
    client.unmount();
    client.clear();
  });

  it('does not ask for what was refreshed meanwhile, or is gone', async () => {
    const client = new QueryClient({ defaultOptions: { queries: { staleTime: 60_000 } } });
    client.mount();
    const behind = screen(false);
    const fresh = shownOn(client, behind, 'fresh');
    const closed = shownOn(client, behind, 'closed');
    await settled();
    client
      .getQueryCache()
      .getAll()
      .forEach((query) => query.invalidate());
    comeBack();
    client.setQueryData(['fresh'], 'told by the live connection');
    closed.close();
    behind.show();
    await settled();
    expect(fresh.queryFn).toHaveBeenCalledTimes(1);
    expect(closed.queryFn).toHaveBeenCalledTimes(1);
    fresh.close();
    client.unmount();
    client.clear();
  });
});
