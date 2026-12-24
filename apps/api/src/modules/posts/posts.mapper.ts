import type { Prisma } from '../../generated/prisma/client.js';
import type { UserSummaryService } from '../directory/user-summary.service.js';
import { type PollResponse, type PostResponse, linkPreviewSchema } from './posts.schemas.js';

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
  editedAt: true,
  authorLeftAt: true,
  city: { select: { id: true, name: true, nameAr: true } },
  community: { select: { id: true, name: true, coverKey: true } },
  linkedEvent: { select: { id: true, title: true } },
  author: { select: { approvedAt: true } },
  images: { select: { key: true }, orderBy: { position: 'asc' } },
  videoKey: true,
  linkPreview: true,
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

/** Still theirs: a post somebody deleted and that stayed behind belongs to nobody. */
export const isBy = (row: Pick<PostRow, 'authorId' | 'authorLeftAt'>, userId: string) =>
  row.authorId === userId && row.authorLeftAt === null;

export function toPost(
  row: PostRow,
  context: {
    viewerId: string;
    people: People;
    circle: PostResponse['circle'];
    imageUrls: string[];
    videoUrl: string | null;
    likedByMe: boolean;
    votedFor: ReadonlySet<string>;
    now: number;
  },
): PostResponse {
  const isMine = isBy(row, context.viewerId);
  // The one place that decides who sees an author: nobody but the author, for an anonymous post.
  const person = !row.isAnonymous || isMine ? context.people.get(row.authorId) : undefined;
  const approvedAt = row.author.approvedAt?.getTime();
  return {
    id: row.id,
    body: row.body,
    createdAt: row.createdAt.toISOString(),
    isEdited: row.editedAt !== null && row.authorLeftAt === null,
    isAnonymous: row.isAnonymous,
    isGlobal: row.isGlobal,
    // Only the list it tops says so: see PostsService.feed.
    isPinned: false,
    isMine,
    isLeft: row.authorLeftAt !== null,
    author: person
      ? { ...person, isNew: approvedAt !== undefined && context.now - approvedAt < NEW_HERE_MS }
      : null,
    city: row.city,
    circle: context.circle,
    event: row.linkedEvent && { id: row.linkedEvent.id, title: row.linkedEvent.title },
    linkPreview: linkPreviewSchema.safeParse(row.linkPreview).data ?? null,
    imageUrls: context.imageUrls,
    videoUrl: context.videoUrl,
    likeCount: row.likeCount,
    commentCount: row.commentCount,
    likedByMe: context.likedByMe,
    poll: row.poll ? toPoll(row.poll, context.votedFor) : null,
  };
}
