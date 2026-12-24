import { type QueryClient, useMutation, useQueryClient } from '@tanstack/react-query';
import type { ReportReason } from '@/features/friends/queries';
import { patchInPages } from '@/features/posts/logic';
import { patchPost, uploadPostPicture } from '@/features/posts/queries';
import type { Picture } from '@/features/media/upload';
import { api, request } from '@/lib/api';
import { pagedQuery } from '@/lib/paging';
import { useInfiniteQuery } from '@/lib/query';

/** What a conversation hangs from. */
export type CommentTarget = { postId: string } | { planId: string };

interface PageQuery {
  parentId?: string;
  cursor?: string;
  limit: number;
}
interface NewComment {
  body: string;
  imageKey?: string;
  gifUrl?: string;
  parentId?: string;
  /** Posts only: under a plan everyone writes as themselves. */
  isAnonymous: boolean;
}

/** The same six calls under `/posts` and under `/plans`. */
function endpoints(target: CommentTarget) {
  if ('postId' in target) {
    const { postId } = target;
    const one = (commentId: string) => ({ params: { path: { postId, commentId } } });
    return {
      list: (query: PageQuery) =>
        api.GET('/v1/posts/{postId}/comments', { params: { path: { postId }, query } }),
      add: (body: NewComment) =>
        api.POST('/v1/posts/{postId}/comments', { params: { path: { postId } }, body }),
      remove: (id: string) => api.DELETE('/v1/posts/{postId}/comments/{commentId}', one(id)),
      like: (id: string) => api.PUT('/v1/posts/{postId}/comments/{commentId}/like', one(id)),
      unlike: (id: string) => api.DELETE('/v1/posts/{postId}/comments/{commentId}/like', one(id)),
      report: (id: string, reason: ReportReason) =>
        api.POST('/v1/posts/{postId}/comments/{commentId}/report', {
          ...one(id),
          body: { reason },
        }),
    };
  }
  const { planId } = target;
  const one = (commentId: string) => ({ params: { path: { planId, commentId } } });
  return {
    list: (query: PageQuery) =>
      api.GET('/v1/plans/{planId}/comments', { params: { path: { planId }, query } }),
    add: ({ body, imageKey, gifUrl, parentId }: NewComment) =>
      api.POST('/v1/plans/{planId}/comments', {
        params: { path: { planId } },
        body: { body, imageKey, gifUrl, parentId },
      }),
    remove: (id: string) => api.DELETE('/v1/plans/{planId}/comments/{commentId}', one(id)),
    like: (id: string) => api.PUT('/v1/plans/{planId}/comments/{commentId}/like', one(id)),
    unlike: (id: string) => api.DELETE('/v1/plans/{planId}/comments/{commentId}/like', one(id)),
    report: (id: string, reason: ReportReason) =>
      api.POST('/v1/plans/{planId}/comments/{commentId}/report', { ...one(id), body: { reason } }),
  };
}

const PAGE = 30;

const fetchComments = (target: CommentTarget, cursor?: string, parentId?: string) =>
  request(() => endpoints(target).list({ cursor, parentId, limit: PAGE }));
export type Comment = Awaited<ReturnType<typeof fetchComments>>['items'][number];

/** The comments of one post or plan; the replies of an open thread are kept under the same key. */
export const commentsKey = (target: CommentTarget) =>
  'postId' in target ? ['comments', 'post', target.postId] : ['comments', 'plan', target.planId];

// ── Reading ──────────────────────────────────────────────────────────────────────────
export const useComments = (target: CommentTarget, enabled = true) =>
  useInfiniteQuery({
    ...pagedQuery(commentsKey(target), (cursor) => fetchComments(target, cursor)),
    enabled,
  });

/** Loaded only once the person opens the thread. */
export const useReplies = (target: CommentTarget, commentId: string, enabled: boolean) =>
  useInfiniteQuery({
    ...pagedQuery([...commentsKey(target), commentId], (cursor) =>
      fetchComments(target, cursor, commentId),
    ),
    enabled,
  });

/** What I wrote, under posts and under plans. */
export const useMyComments = (enabled = true) =>
  useInfiniteQuery({
    ...pagedQuery(['comments', 'mine'], (cursor) =>
      request(() =>
        api.GET('/v1/posts/comments/mine', { params: { query: { cursor, limit: 20 } } }),
      ),
    ),
    enabled,
  });

/** What somebody else wrote under their own name, where I can read it too. */
export const useCommentsOf = (userId: string, enabled = true) =>
  useInfiniteQuery({
    ...pagedQuery(['comments', 'of', userId], (cursor) =>
      request(() =>
        api.GET('/v1/users/{id}/comments', {
          params: { path: { id: userId }, query: { cursor, limit: 20 } },
        }),
      ),
    ),
    enabled,
  });

// ── Changing ─────────────────────────────────────────────────────────────────────────
/** After a comment is added or removed: the list, my own list, and the number on the post or plan. */
function refresh(client: QueryClient, target: CommentTarget) {
  void client.invalidateQueries({ queryKey: commentsKey(target) });
  void client.invalidateQueries({ queryKey: ['comments', 'mine'] });
  // Writing under a plan asks to join it, which every list of plans shows.
  if ('planId' in target) void client.invalidateQueries({ queryKey: ['plans'] });
}

export function useAddComment(target: CommentTarget) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (input: {
      body: string;
      isAnonymous: boolean;
      image: Picture | null;
      gifUrl?: string;
      parentId?: string;
    }) => {
      const imageKey = input.image ? await uploadPostPicture('comment', input.image) : undefined;
      return request(() =>
        endpoints(target).add({
          body: input.body.trim(),
          isAnonymous: input.isAnonymous,
          parentId: input.parentId,
          imageKey,
          gifUrl: input.gifUrl,
        }),
      );
    },
    onSuccess: () => {
      refresh(client, target);
      if ('postId' in target)
        patchPost(client, target.postId, (p) => ({ ...p, commentCount: p.commentCount + 1 }));
    },
  });
}

export function useDeleteComment(target: CommentTarget) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (commentId: string) => request(() => endpoints(target).remove(commentId)),
    onSuccess: () => {
      refresh(client, target);
      if ('planId' in target) return;
      // Its replies went with it, so how many are left is for the server to say.
      void client.invalidateQueries({ queryKey: ['posts', 'detail', target.postId] });
      void client.invalidateQueries({ queryKey: ['posts', 'feed'] });
    },
  });
}

export function useLikeComment(target: CommentTarget) {
  const client = useQueryClient();
  const patch = (id: string, change: (comment: Comment) => Comment) =>
    client.setQueriesData<{ pages: { items: Comment[] }[] }>(
      { queryKey: commentsKey(target) },
      (data) => patchInPages(data, id, change),
    );
  return useMutation({
    mutationFn: ({ id, likedByMe }: Pick<Comment, 'id' | 'likedByMe'>) =>
      request(() => endpoints(target)[likedByMe ? 'unlike' : 'like'](id)),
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

export const reportComment = (target: CommentTarget, commentId: string, reason: ReportReason) =>
  request(() => endpoints(target).report(commentId, reason));
