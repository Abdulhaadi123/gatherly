import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { VideoPlayer } from 'expo-video';
import { api, request } from '@/lib/api';
import { createOneOf } from '@/lib/one-of';
import { pagedQuery } from '@/lib/paging';
import { useInfiniteQuery } from '@/lib/query';
import type { PickedVideo } from '@/features/media/pick-video';
import { uploadPostPicture, uploadPostVideo } from './queries';

const PAGE = 10;

/** The clip that plays by itself, without sound: the first one in view in the list on screen. */
export const clipInView = createOneOf();

export function setSound(player: VideoPlayer, on: boolean) {
  player.muted = !on;
}

const fetchClips = (eventId: string, cursor?: string) =>
  request(() =>
    api.GET('/v1/events/{eventId}/clips', {
      params: { path: { eventId }, query: { cursor, limit: PAGE } },
    }),
  );
export type EventClip = Awaited<ReturnType<typeof fetchClips>>['items'][number];

// The key starts with 'posts','feed' because a clip is a post: likes and deletes refresh it too.
export const useEventClips = (eventId: string) =>
  useInfiniteQuery(
    pagedQuery(['posts', 'feed', 'event-clips', eventId], (c) => fetchClips(eventId, c)),
  );

export function useAddClip(eventId: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (video: PickedVideo) => {
      const videoKey = await uploadPostVideo(video);
      const imageKey = video.poster ? await uploadPostPicture('post', video.poster) : undefined;
      return request(() =>
        api.POST('/v1/events/{eventId}/clips', {
          params: { path: { eventId } },
          body: { videoKey, imageKey },
        }),
      );
    },
    onSuccess: () => void client.invalidateQueries({ queryKey: ['posts', 'feed'] }),
  });
}

export function useRemoveClip() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (path: { eventId: string; clipId: string }) =>
      request(() => api.DELETE('/v1/events/{eventId}/clips/{clipId}', { params: { path } })),
    onSuccess: () => void client.invalidateQueries({ queryKey: ['posts', 'feed'] }),
  });
}
