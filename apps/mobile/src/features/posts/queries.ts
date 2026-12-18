import { ApiError } from '@gatherly/api-client';
import {
  type QueryClient,
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import { api, request } from '@/lib/api';
import { pagedQuery } from '@/lib/paging';
import { normalizeImageType, type PickedFile, sendToStorage } from '@/features/profile/upload';
import type { ReportReason } from '@/features/friends/queries';
import { cleanOptions, patchInPages, type PollDraft } from './logic';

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

const fetchComments = (postId: string, cursor?: string, parentId?: string) =>
  request(() =>
    api.GET('/v1/posts/{postId}/comments', {
      params: { path: { postId }, query: { cursor, parentId, limit: 30 } },
    }),
  );
export type PostComment = Awaited<ReturnType<typeof fetchComments>>['items'][number];

// ── Reading ──────────────────────────────────────────────────────────────────────────
export const useFeed = (filters: FeedFilters) =>
  useInfiniteQuery(
    pagedQuery(
      ['posts', 'feed', filters.circleId ?? 'home', filters.sort, filters.global ?? false],
      (cursor) => fetchFeed(filters, cursor),
    ),
  );

export const usePost = (postId: string) =>
  useQuery({
    queryKey: ['posts', 'detail', postId],
    queryFn: () => request(() => api.GET('/v1/posts/{postId}', { params: { path: { postId } } })),
  });

export const useComments = (postId: string) =>
  useInfiniteQuery(pagedQuery(['posts', 'comments', postId], (c) => fetchComments(postId, c)));

/** Loaded only once the person opens the thread. Its key sits under the post's comments. */
export const useReplies = (postId: string, commentId: string, enabled: boolean) =>
  useInfiniteQuery({
    ...pagedQuery(['posts', 'comments', postId, commentId], (c) =>
      fetchComments(postId, c, commentId),
    ),
    enabled,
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
function patchPost(client: QueryClient, postId: string, change: (post: Post) => Post) {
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

export function useDeletePost() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (postId: string) =>
      request(() => api.DELETE('/v1/posts/{postId}', { params: { path: { postId } } })),
    onSuccess: () => void client.invalidateQueries({ queryKey: ['posts', 'feed'] }),
  });
}

async function uploadPicture(
  purpose: 'post' | 'comment',
  file: PickedFile & { sizeBytes: number },
) {
  const contentType = normalizeImageType(file.mimeType, file.uri);
  if (!contentType)
    throw new ApiError(400, 'unsupported_image', 'Use a JPEG, PNG or WebP picture.');
  const ticket = await request(() =>
    api.POST('/v1/posts/image-upload-url', {
      body: { purpose, contentType, sizeBytes: file.sizeBytes },
    }),
  );
  await sendToStorage(ticket, file, contentType);
  return ticket.key;
}

export interface NewPost {
  body: string;
  image: (PickedFile & { sizeBytes: number }) | null;
  poll: PollDraft | null;
  isAnonymous: boolean;
  isGlobal: boolean;
  circleId?: string;
}

export function useCreatePost() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (post: NewPost) => {
      const imageKey = post.image ? await uploadPicture('post', post.image) : undefined;
      return request(() =>
        api.POST('/v1/posts', {
          body: {
            body: post.body.trim(),
            circleId: post.circleId,
            isAnonymous: post.isAnonymous,
            isGlobal: post.isGlobal,
            imageKey,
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

export function useAddComment(postId: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (input: {
      body: string;
      isAnonymous: boolean;
      image: (PickedFile & { sizeBytes: number }) | null;
      parentId?: string;
    }) => {
      const imageKey = input.image ? await uploadPicture('comment', input.image) : undefined;
      return request(() =>
        api.POST('/v1/posts/{postId}/comments', {
          params: { path: { postId } },
          body: {
            body: input.body.trim(),
            isAnonymous: input.isAnonymous,
            parentId: input.parentId,
            imageKey,
          },
        }),
      );
    },
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: ['posts', 'comments', postId] });
      patchPost(client, postId, (p) => ({ ...p, commentCount: p.commentCount + 1 }));
    },
  });
}

export function useDeleteComment(postId: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (commentId: string) =>
      request(() =>
        api.DELETE('/v1/posts/{postId}/comments/{commentId}', {
          params: { path: { postId, commentId } },
        }),
      ),
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: ['posts', 'comments', postId] });
      void client.invalidateQueries({ queryKey: ['posts', 'detail', postId] });
      void client.invalidateQueries({ queryKey: ['posts', 'feed'] });
    },
  });
}

export function reportContent(
  target: { postId: string; commentId?: string },
  reason: ReportReason,
) {
  const { postId, commentId } = target;
  return commentId
    ? request(() =>
        api.POST('/v1/posts/{postId}/comments/{commentId}/report', {
          params: { path: { postId, commentId } },
          body: { reason },
        }),
      )
    : request(() =>
        api.POST('/v1/posts/{postId}/report', { params: { path: { postId } }, body: { reason } }),
      );
}

export function useLikeComment(postId: string) {
  const client = useQueryClient();
  // The comment may sit in the post's list or in an open thread; both live under this key.
  const patch = (id: string, change: (comment: PostComment) => PostComment) =>
    client.setQueriesData<{ pages: { items: PostComment[] }[] }>(
      { queryKey: ['posts', 'comments', postId] },
      (data) => patchInPages(data, id, change),
    );
  return useMutation({
    mutationFn: (comment: Pick<PostComment, 'id' | 'likedByMe'>) => {
      const params = { params: { path: { postId, commentId: comment.id } } };
      return comment.likedByMe
        ? request(() => api.DELETE('/v1/posts/{postId}/comments/{commentId}/like', params))
        : request(() => api.PUT('/v1/posts/{postId}/comments/{commentId}/like', params));
    },
    onMutate: (comment) =>
      patch(comment.id, (c) => ({
        ...c,
        likedByMe: !comment.likedByMe,
        likeCount: Math.max(0, c.likeCount + (comment.likedByMe ? -1 : 1)),
      })),
    onSuccess: (result, comment) => patch(comment.id, (c) => ({ ...c, ...result })),
    onError: (_error, comment) =>
      patch(comment.id, (c) => ({
        ...c,
        likedByMe: comment.likedByMe,
        likeCount: Math.max(0, c.likeCount + (comment.likedByMe ? 1 : -1)),
      })),
  });
}
