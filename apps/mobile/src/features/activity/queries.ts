import { api, request } from '@/lib/api';
import { pagedQuery } from '@/lib/paging';
import { useInfiniteQuery, useQuery } from '@/lib/query';

/** How much I did, and whom I write with most. */
export const useActivity = () =>
  useQuery({
    queryKey: ['me', 'activity'],
    queryFn: () => request(() => api.GET('/v1/me/activity')),
  });

export const useLikedPosts = () =>
  useInfiniteQuery(
    pagedQuery(['posts', 'feed', 'liked'], (cursor) =>
      request(() => api.GET('/v1/posts/liked', { params: { query: { cursor, limit: 20 } } })),
    ),
  );
