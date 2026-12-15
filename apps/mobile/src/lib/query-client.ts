import { ApiError } from '@gatherly/api-client';
import { QueryClient } from '@tanstack/react-query';

/** Client errors (4xx) will not change on retry; network and 5xx errors might. */
export function shouldRetry(failureCount: number, error: unknown): boolean {
  if (error instanceof ApiError && error.status >= 400 && error.status < 500) return false;
  return failureCount < 2;
}

export function createQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 30_000,
        gcTime: 5 * 60_000,
        retry: shouldRetry,
        // There is no "window focus" on a phone; screens refetch when they mount.
        refetchOnWindowFocus: false,
      },
    },
  });
}
