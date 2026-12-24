import { useSyncExternalStore } from 'react';

/**
 * Remembers which one of many mounted things is "it": the video that plays, the clip in view. Only
 * the one that stops and the one that starts are drawn again, not the list around them.
 */
export function createOneOf() {
  let current: string | null = null;
  const listeners = new Set<() => void>();
  const subscribe = (listener: () => void) => {
    listeners.add(listener);
    return () => listeners.delete(listener);
  };
  return {
    set(id: string | null) {
      if (id === current) return;
      current = id;
      listeners.forEach((listener) => listener());
    },
    is: (id: string) => id === current,
    useIs: (id: string) => useSyncExternalStore(subscribe, () => id === current),
  };
}
