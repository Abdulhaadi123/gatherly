import type { Prisma } from '../../generated/prisma/client.js';
import type { UserSummaryService } from '../directory/user-summary.service.js';
import type { CommentResponse, PollResponse, PostResponse } from './posts.schemas.js';

/** What a post needs from the database to be shown. */
export const postSelect = {
  id: true,
  authorId: true,
  body: true,
  isAnonymous: true,
  isGlobal: true,
  likeCount: true,
  commentCount: true,
  createdAt: true,
  city: { select: { id: true, name: true, nameAr: true } },
  community: { select: { id: true, name: true } },
  author: { select: { approvedAt: true } },
  images: { select: { key: true }, orderBy: { position: 'asc' } },
  poll: {
    select: {
      allowMultiple: true,
      options: {
        select: { id: true, text: true, voteCount: true },
        orderBy: { position: 'asc' },
      },
    },
  },
} satisfies Prisma.PostSelect;
export type PostRow = Prisma.PostGetPayload<{ select: typeof postSelect }>;

export const commentSelect = {
  id: true,
  parentId: true,
  likeCount: true,
  authorId: true,
  body: true,
  isAnonymous: true,
  imageKey: true,
  createdAt: true,
} satisfies Prisma.CommentSelect;
export type CommentRow = Prisma.CommentGetPayload<{ select: typeof commentSelect }>;

type People = Awaited<ReturnType<UserSummaryService['summaries']>>;

const NEW_HERE_MS = 14 * 86_400_000;

export function toPoll(
  poll: NonNullable<PostRow['poll']>,
  votedFor: ReadonlySet<string>,
): PollResponse {
  return {
    allowMultiple: poll.allowMultiple,
    totalVotes: poll.options.reduce((sum, o) => sum + o.voteCount, 0),
    options: poll.options.map((o) => ({ ...o, votedByMe: votedFor.has(o.id) })),
  };
}

export function toPost(
  row: PostRow,
  context: {
    viewerId: string;
    people: People;
    imageUrls: string[];
    likedByMe: boolean;
    votedFor: ReadonlySet<string>;
    now: number;
  },
): PostResponse {
  const isMine = row.authorId === context.viewerId;
  // The one place that decides who sees an author: nobody but the author, for an anonymous post.
  const person = !row.isAnonymous || isMine ? context.people.get(row.authorId) : undefined;
  const approvedAt = row.author.approvedAt?.getTime();
  return {
    id: row.id,
    body: row.body,
    createdAt: row.createdAt.toISOString(),
    isAnonymous: row.isAnonymous,
    isGlobal: row.isGlobal,
    isMine,
    author: person
      ? { ...person, isNew: approvedAt !== undefined && context.now - approvedAt < NEW_HERE_MS }
      : null,
    city: row.city,
    circle: row.community,
    imageUrls: context.imageUrls,
    likeCount: row.likeCount,
    commentCount: row.commentCount,
    likedByMe: context.likedByMe,
    poll: row.poll ? toPoll(row.poll, context.votedFor) : null,
  };
}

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
