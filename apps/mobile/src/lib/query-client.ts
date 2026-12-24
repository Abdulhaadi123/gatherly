import { ApiError } from '@gatherly/api-client';
import { QueryClient } from '@tanstack/react-query';
import { forgetLongLists } from './paging';

/**
 * For what the live connection tells anyway: only a signal that got lost is found this way. With ten
 * thousand people in the app, asking every minute would be hundreds of requests a second for nothing.
 */
export const SELDOM_MS = 5 * 60_000;

/**
 * Client errors (4xx) will not change on retry; network and 5xx errors might. A server that is too busy
 * says when to come back: that is worth waiting for, because more of them are being started.
 */
export function shouldRetry(failureCount: number, error: unknown): boolean {
  if (error instanceof ApiError && error.status >= 400 && error.status < 500) return false;
  const busy = error instanceof ApiError && error.retryAfter !== undefined;
  return failureCount < (busy ? 4 : 2);
}

/**
 * How long to wait before asking again: what the server asked for, or a second, then two. Never to the
 * moment, because after a hiccup every phone in the city asks again.
 */
export function retryDelay(failureCount: number, error: unknown): number {
  const asked = error instanceof ApiError ? error.retryAfter : undefined;
  const wait = asked ? asked * 1000 : Math.min(1000 * 2 ** failureCount, 30_000);
  return wait * (1 + Math.random() / 2);
}

export function createQueryClient(): QueryClient {
  const client = new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 30_000,
        gcTime: 5 * 60_000,
        retry: shouldRetry,
        retryDelay,
      },
    },
  });
  forgetLongLists(client.getQueryCache());
  return client;
}
