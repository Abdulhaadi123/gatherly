/** The part of a screen's navigation this needs. */
interface Screen {
  isFocused(): boolean;
  addListener(event: 'focus', listener: () => void): () => void;
}
/** The part of a cached query this needs. */
interface Refreshable {
  isActive(): boolean;
  isStale(): boolean;
  fetch(options: undefined, how: { cancelRefetch: false }): Promise<unknown>;
}

/** What each screen out of sight still has to refresh. */
const waiting = new WeakMap<Screen, Set<Refreshable>>();

/**
 * Coming back to the app refreshes what the person is looking at. The other tabs, and the screens
 * below this one, are still there too: they wait until they are looked at, which often never happens.
 * Says whether this is a query of the screen in front; if not, it is refreshed when that screen is.
 */
export function isSeen(screen: Screen | undefined, query: Refreshable): boolean {
  if (!screen || screen.isFocused()) return true;
  const queries = waiting.get(screen);
  if (queries) {
    queries.add(query);
    return false;
  }
  const missed = new Set([query]);
  waiting.set(screen, missed);
  const stop = screen.addListener('focus', () => {
    stop();
    waiting.delete(screen);
    for (const each of missed)
      if (each.isActive() && each.isStale())
        // A failure is shown by the screen itself.
        void each.fetch(undefined, { cancelRefetch: false }).catch(() => undefined);
  });
  return false;
}
