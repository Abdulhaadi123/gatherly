import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { ReportReason } from '@/features/friends/queries';
import { type Picture, uploadPicture } from '@/features/media/upload';
import { api, request } from '@/lib/api';
import { pagedQuery } from '@/lib/paging';
import { useInfiniteQuery, useQuery } from '@/lib/query';

const PAGE = 20;
const one = (listingId: string) => ({ params: { path: { listingId } } });

const fetchListings = (cursor?: string) =>
  request(() => api.GET('/v1/thrift', { params: { query: { cursor, limit: PAGE } } }));
export type ListingCard = Awaited<ReturnType<typeof fetchListings>>['items'][number];

const fetchMine = (cursor?: string) =>
  request(() => api.GET('/v1/thrift/mine', { params: { query: { cursor, limit: PAGE } } }));
export type MyListing = Awaited<ReturnType<typeof fetchMine>>['items'][number];

const fetchListing = (listingId: string) =>
  request(() => api.GET('/v1/thrift/{listingId}', one(listingId)));

/** What is for sale in my city, newest first. */
export const useListings = () => useInfiniteQuery(pagedQuery(['thrift', 'city'], fetchListings));
export const useMyListings = () => useInfiniteQuery(pagedQuery(['thrift', 'mine'], fetchMine));
export const useListing = (listingId: string) =>
  useQuery({
    queryKey: ['thrift', 'detail', listingId],
    queryFn: () => fetchListing(listingId),
  });

/** Every change to an item shows in the city's list, in mine and on its page. */
function useThriftMutation<V, R>(call: (variables: V) => Promise<R>) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: call,
    onSuccess: () => void client.invalidateQueries({ queryKey: ['thrift'] }),
  });
}

export const useSell = () =>
  useThriftMutation(async (item: { title: string; priceMinor: number; photo: Picture }) => {
    const photoKey = await uploadPicture(item.photo, (body) =>
      request(() => api.POST('/v1/thrift/photo-upload-url', { body })),
    );
    return request(() =>
      api.POST('/v1/thrift', {
        body: { title: item.title.trim(), priceMinor: item.priceMinor, photoKey },
      }),
    );
  });

export const useMarkSold = () =>
  useThriftMutation((listingId: string) =>
    request(() => api.POST('/v1/thrift/{listingId}/sold', one(listingId))),
  );
export const useRemoveListing = () =>
  useThriftMutation((listingId: string) =>
    request(() => api.DELETE('/v1/thrift/{listingId}', one(listingId))),
  );

/** Opens the chat with the seller. */
export const useContactSeller = () =>
  useMutation({
    mutationFn: (listingId: string) =>
      request(() => api.POST('/v1/thrift/{listingId}/contact', one(listingId))),
  });

export const reportListing = (listingId: string, reason: ReportReason) =>
  request(() => api.POST('/v1/thrift/{listingId}/report', { ...one(listingId), body: { reason } }));
