import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { api, request } from '@/lib/api';
import { pagedQuery } from '@/lib/paging';

const PAGE = 20;
/** Written by the team, so it changes rarely. */
const STALE_MS = 5 * 60_000;

const fetchPromos = (cursor?: string) =>
  request(() => api.GET('/v1/promos', { params: { query: { cursor, limit: PAGE } } }));
export type Promo = Awaited<ReturnType<typeof fetchPromos>>['items'][number];

/** Offers and news for my city. */
export const usePromos = () =>
  useInfiniteQuery({ ...pagedQuery(['growth', 'promos'], fetchPromos), staleTime: STALE_MS });

const fetchSupport = () => request(() => api.GET('/v1/support'));
export type Sponsor = Awaited<ReturnType<typeof fetchSupport>>['sponsors'][number];

/** How to help with advertising here, and who does. */
export const useSupport = () =>
  useQuery({ queryKey: ['growth', 'support'], queryFn: fetchSupport, staleTime: STALE_MS });

/** The code I can bring one friend in with, and whether it was used. */
export const useReferral = (enabled: boolean) =>
  useQuery({
    queryKey: ['growth', 'referral'],
    queryFn: () => request(() => api.GET('/v1/me/referral')),
    enabled,
  });
