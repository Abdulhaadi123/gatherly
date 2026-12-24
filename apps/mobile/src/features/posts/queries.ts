import { type QueryClient, useMutation, useQueryClient } from '@tanstack/react-query';
import { api, request } from '@/lib/api';
import { pagedQuery } from '@/lib/paging';
import { useInfiniteQuery, useQuery } from '@/lib/query';
import { type Picture, uploadPicture } from '@/features/media/upload';
import type { ReportReason } from '@/features/friends/queries';
import { cleanOptions, patchInPages, type PollDraft } from './logic';
import { type PickedVideo, uploadVideo } from '@/features/media/pick-video';

const PAGE = 20;

export type Sort = 'recommended' | 'latest';
export interface FeedFilters {
  sort: Sort;
  /** Activity feed: also show global posts from other cities. */
  global?: boolean;
  /** A circle's posts instead of the activity feed. */
  circleId?: string;
}

// ── Types from the contract ──────────────────────────────────────────────────────────
const fetchFeed = (filters: FeedFilters, cursor?: string) =>
  request(() =>
    api.GET('/v1/posts', {
      params: {
        query: {
          sort: filters.sort,
          global: filters.global ?? false,
          circleId: filters.circleId,
          cursor,
          limit: PAGE,
        },
      },
    }),
  );
export type Post = Awaited<ReturnType<typeof fetchFeed>>['items'][number];

// ── Reading ──────────────────────────────────────────────────────────────────────────
export const useFeed = (filters: FeedFilters) =>
  useInfiniteQuery(
    pagedQuery(
      ['posts', 'feed', filters.circleId ?? 'home', filters.sort, filters.global ?? false],
      (cursor) => fetchFeed(filters, cursor),
    ),
  );

// The key starts with 'posts','feed' so likes and deletes refresh these lists too.
export const useMyPosts = (where?: 'feed' | 'circle', enabled = true) =>
  useInfiniteQuery({
    ...pagedQuery(['posts', 'feed', 'mine', where ?? 'all'], (cursor) =>
      request(() =>
        api.GET('/v1/posts/mine', { params: { query: { in: where, cursor, limit: PAGE } } }),
      ),
    ),
    enabled,
  });

/** What somebody else wrote under their own name. */
export const usePostsOf = (userId: string, enabled = true) =>
  useInfiniteQuery({
    ...pagedQuery(['posts', 'feed', 'of', userId], (cursor) =>
      request(() =>
        api.GET('/v1/users/{id}/posts', {
          params: { path: { id: userId }, query: { cursor, limit: PAGE } },
        }),
      ),
    ),
    enabled,
  });

export const usePost = (postId: string) =>
  useQuery({
    queryKey: ['posts', 'detail', postId],
    queryFn: () => request(() => api.GET('/v1/posts/{postId}', { params: { path: { postId } } })),
  });

/** What a post said, oldest first; the last one is what it says now. */
export const usePostHistory = (postId: string) =>
  useQuery({
    queryKey: ['posts', 'history', postId],
    queryFn: () =>
      request(() => api.GET('/v1/posts/{postId}/history', { params: { path: { postId } } })),
  });

export const useLikers = (postId: string) =>
  useInfiniteQuery(
    pagedQuery(['posts', 'likers', postId], (cursor) =>
      request(() =>
        api.GET('/v1/posts/{postId}/likes', {
          params: { path: { postId }, query: { cursor, limit: 30 } },
        }),
      ),
    ),
  );

// ── Changing ─────────────────────────────────────────────────────────────────────────
/** A post can sit in several cached feeds and in its own page: change it in all of them. */
export function patchPost(client: QueryClient, postId: string, change: (post: Post) => Post) {
  client.setQueriesData<{ pages: { items: Post[] }[] }>({ queryKey: ['posts', 'feed'] }, (data) =>
    patchInPages(data, postId, change),
  );
  client.setQueryData<Post>(['posts', 'detail', postId], (post) => (post ? change(post) : post));
}

/** Like or unlike. The heart moves at once and is put back if the server says no. */
export function useLike() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (post: Pick<Post, 'id' | 'likedByMe'>) => {
      const params = { params: { path: { postId: post.id } } };
      return post.likedByMe
        ? request(() => api.DELETE('/v1/posts/{postId}/like', params))
        : request(() => api.PUT('/v1/posts/{postId}/like', params));
    },
    onMutate: (post) =>
      patchPost(client, post.id, (p) => ({
        ...p,
        likedByMe: !post.likedByMe,
        likeCount: Math.max(0, p.likeCount + (post.likedByMe ? -1 : 1)),
      })),
    onSuccess: (result, post) => patchPost(client, post.id, (p) => ({ ...p, ...result })),
    onError: (_error, post) =>
      patchPost(client, post.id, (p) => ({
        ...p,
        likedByMe: post.likedByMe,
        likeCount: Math.max(0, p.likeCount + (post.likedByMe ? 1 : -1)),
      })),
    onSettled: (_result, _error, post) =>
      void client.invalidateQueries({ queryKey: ['posts', 'likers', post.id] }),
  });
}

export function useVote(postId: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (optionIds: string[]) =>
      request(() =>
        api.PUT('/v1/posts/{postId}/poll-vote', {
          params: { path: { postId } },
          body: { optionIds },
        }),
      ),
    onSuccess: (poll) => patchPost(client, postId, (p) => ({ ...p, poll })),
  });
}

export function useUpdatePost(postId: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (body: string) =>
      request(() =>
        api.PATCH('/v1/posts/{postId}', { params: { path: { postId } }, body: { body } }),
      ),
    onSuccess: (post) => {
      patchPost(client, postId, (p) => ({ ...post, isPinned: p.isPinned }));
      void client.invalidateQueries({ queryKey: ['posts', 'history', postId] });
    },
  });
}

export function useDeletePost() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (postId: string) =>
      request(() => api.DELETE('/v1/posts/{postId}', { params: { path: { postId } } })),
    // Its own page too: with comments under it, the post stays without its author.
    onSuccess: (_result, postId) => {
      void client.invalidateQueries({ queryKey: ['posts', 'feed'] });
      void client.invalidateQueries({ queryKey: ['posts', 'detail', postId] });
    },
  });
}

export const uploadPostPicture = (purpose: 'post' | 'comment', file: Picture) =>
  uploadPicture(file, (body) =>
    request(() => api.POST('/v1/posts/image-upload-url', { body: { purpose, ...body } })),
  );
export const uploadPostVideo = (file: PickedVideo) =>
  uploadVideo(file, (body) => request(() => api.POST('/v1/posts/video-upload-url', { body })));

export interface NewPost {
  body: string;
  image: Picture | null;
  video: PickedVideo | null;
  poll: PollDraft | null;
  isAnonymous: boolean;
  isGlobal: boolean;
  circleId?: string;
}

export function useCreatePost() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (post: NewPost) => {
      // With a video, the picture sent along is its poster.
      const picture = post.video ? post.video.poster : post.image;
      const videoKey = post.video ? await uploadPostVideo(post.video) : undefined;
      const imageKey = picture ? await uploadPostPicture('post', picture) : undefined;
      return request(() =>
        api.POST('/v1/posts', {
          body: {
            body: post.body.trim(),
            circleId: post.circleId,
            isAnonymous: post.isAnonymous,
            isGlobal: post.isGlobal,
            imageKey,
            videoKey,
            poll: post.poll
              ? { allowMultiple: post.poll.allowMultiple, options: cleanOptions(post.poll.options) }
              : undefined,
          },
        }),
      );
    },
    onSuccess: () => void client.invalidateQueries({ queryKey: ['posts', 'feed'] }),
  });
}

export const reportPost = (postId: string, reason: ReportReason) =>
  request(() =>
    api.POST('/v1/posts/{postId}/report', { params: { path: { postId } }, body: { reason } }),
  );
