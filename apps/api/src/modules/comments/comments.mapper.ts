import type { Prisma } from '../../generated/prisma/client.js';
import type { UserSummaryService } from '../directory/user-summary.service.js';
import type { CommentResponse } from './comments.schemas.js';

export const commentSelect = {
  id: true,
  parentId: true,
  likeCount: true,
  authorId: true,
  body: true,
  isAnonymous: true,
  imageKey: true,
  gifUrl: true,
  createdAt: true,
} satisfies Prisma.CommentSelect;
export type CommentRow = Prisma.CommentGetPayload<{ select: typeof commentSelect }>;

type People = Awaited<ReturnType<UserSummaryService['summaries']>>;

export function toComment(
  row: CommentRow,
  context: {
    viewerId: string;
    people: People;
    imageUrl: string | null;
    likedByMe: boolean;
    replyCount: number;
  },
): CommentResponse {
  const isMine = row.authorId === context.viewerId;
  const person = !row.isAnonymous || isMine ? context.people.get(row.authorId) : undefined;
  return {
    id: row.id,
    parentId: row.parentId,
    likeCount: row.likeCount,
    likedByMe: context.likedByMe,
    replyCount: context.replyCount,
    body: row.body,
    createdAt: row.createdAt.toISOString(),
    isAnonymous: row.isAnonymous,
    isMine,
    author: person ?? null,
    imageUrl: context.imageUrl,
  };
}
