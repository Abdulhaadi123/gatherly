import * as reactQuery from '@tanstack/react-query';
import { NavigationContext } from 'expo-router/react-navigation';
import { useContext } from 'react';
import { isSeen } from './when-seen';

type OnReturn = (query: reactQuery.Query) => boolean;

/** Only the screen in front asks again when the person comes back to the app. */
function useOnReturn(asked: unknown): OnReturn {
  const screen = useContext(NavigationContext);
  return (query) =>
    (typeof asked === 'function' ? (asked as OnReturn)(query) : asked !== false) &&
    isSeen(screen, query);
}

/**
 * `useQuery` and `useInfiniteQuery` for screens: use these and not the library's own, which would
 * refresh every tab that was ever opened each time the app comes back.
 */
export const useQuery = ((options: reactQuery.UseQueryOptions, client?: reactQuery.QueryClient) => {
  const refetchOnWindowFocus = useOnReturn(options.refetchOnWindowFocus);
  return reactQuery.useQuery({ ...options, refetchOnWindowFocus }, client);
}) as typeof reactQuery.useQuery;

export const useInfiniteQuery = ((
  options: reactQuery.UseInfiniteQueryOptions,
  client?: reactQuery.QueryClient,
) => {
  const refetchOnWindowFocus = useOnReturn(options.refetchOnWindowFocus) as never;
  return reactQuery.useInfiniteQuery({ ...options, refetchOnWindowFocus }, client);
}) as typeof reactQuery.useInfiniteQuery;
