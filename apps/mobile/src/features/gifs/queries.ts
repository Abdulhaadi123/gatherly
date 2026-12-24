import { useInfiniteQuery } from '@tanstack/react-query';
import { api, request } from '@/lib/api';

const PAGE = 24;

const fetchGifs = (q: string, offset: number) =>
  request(() => api.GET('/v1/gifs', { params: { query: { q, offset, limit: PAGE } } }));
export type Gif = Awaited<ReturnType<typeof fetchGifs>>['items'][number];

/** What people are sending now, or what matches `q`. */
export const useGifs = (q = '') =>
  useInfiniteQuery({
    queryKey: ['gifs', q],
    queryFn: ({ pageParam }) => fetchGifs(q, pageParam),
    initialPageParam: 0,
    getNextPageParam: (last) => last.nextOffset ?? undefined,
    staleTime: 5 * 60_000,
  });

/** False where the server has no GIF library, so that nobody is offered an empty one. */
export const useGifsAvailable = () => useGifs().data?.pages[0]?.available ?? false;
