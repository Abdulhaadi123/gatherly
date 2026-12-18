import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import type { CursorQuery } from '../../common/pagination/pagination.js';
import { PrismaService } from '../../infrastructure/prisma/prisma.service.js';
import { UserSummaryService } from '../directory/user-summary.service.js';
import { BlocksService } from '../friends/blocks.service.js';
import { visibleComment } from './comment-thread.js';
import { postSelect, toPoll } from './posts.mapper.js';
import { PostsService } from './posts.service.js';
import type { PollResponse } from './posts.schemas.js';

/** Likes and poll votes. Both keep a counter next to the rows, and both change it in the same transaction. */
@Injectable()
export class ReactionsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly posts: PostsService,
    private readonly summaries: UserSummaryService,
    private readonly blocks: BlocksService,
  ) {}

  /** Idempotent: liking twice (or two taps at once) counts once. */
  async like(userId: string, postId: string) {
    await this.posts.assertReadable(userId, postId);
    return this.prisma.$transaction(async (tx) => {
      const added = await tx.postLike.createMany({
        data: [{ postId, userId }],
        skipDuplicates: true,
      });
      const select = { likeCount: true } as const;
      const post =
        added.count === 1
          ? await tx.post.update({
              where: { id: postId },
              data: { likeCount: { increment: 1 } },
              select,
            })
          : await tx.post.findUniqueOrThrow({ where: { id: postId }, select });
      return { likeCount: post.likeCount, likedByMe: true };
    });
  }

  async unlike(userId: string, postId: string) {
    await this.posts.assertReadable(userId, postId);
    return this.prisma.$transaction(async (tx) => {
      const removed = await tx.postLike.deleteMany({ where: { postId, userId } });
      const select = { likeCount: true } as const;
      const post =
        removed.count === 1
          ? await tx.post.update({
              where: { id: postId },
              data: { likeCount: { decrement: 1 } },
              select,
            })
          : await tx.post.findUniqueOrThrow({ where: { id: postId }, select });
      return { likeCount: post.likeCount, likedByMe: false };
    });
  }

  /** Likes or unlikes a comment. Repeating either changes nothing. */
  async likeComment(userId: string, postId: string, commentId: string, liked: boolean) {
    await this.posts.assertReadable(userId, postId);
    const comment = await this.prisma.comment.findFirst({
      where: { AND: [{ id: commentId, postId }, visibleComment(userId, this.blocks)] },
      select: { id: true },
    });
    if (!comment)
      throw new NotFoundException({
        code: 'comment_not_found',
        message: 'This comment was not found.',
      });

    return this.prisma.$transaction(async (tx) => {
      const changed = liked
        ? await tx.commentLike.createMany({ data: [{ commentId, userId }], skipDuplicates: true })
        : await tx.commentLike.deleteMany({ where: { commentId, userId } });
      const select = { likeCount: true } as const;
      const fresh =
        changed.count === 1
          ? await tx.comment.update({
              where: { id: commentId },
              data: { likeCount: { increment: liked ? 1 : -1 } },
              select,
            })
          : await tx.comment.findUniqueOrThrow({ where: { id: commentId }, select });
      return { likeCount: fresh.likeCount, likedByMe: liked };
    });
  }

  /** Who liked a post, without anyone the viewer has a block with. */
  async likers(viewerId: string, postId: string, query: CursorQuery) {
    await this.posts.assertReadable(viewerId, postId);
    const rows = await this.prisma.postLike.findMany({
      where: { postId, user: { status: 'ACTIVE', ...this.blocks.visibleTo(viewerId) } },
      orderBy: { userId: 'asc' },
      take: query.limit + 1,
      ...(query.cursor
        ? { cursor: { postId_userId: { postId, userId: query.cursor } }, skip: 1 }
        : {}),
      select: { userId: true },
    });
    const slice = rows.slice(0, query.limit);
    const people = await this.summaries.summaries(slice.map((r) => r.userId));
    return {
      items: slice.flatMap((r) => {
        const person = people.get(r.userId);
        return person ? [person] : [];
      }),
      nextCursor: rows.length > query.limit ? (slice.at(-1)?.userId ?? null) : null,
    };
  }

  /** Replaces the person's vote with `optionIds` (none = take the vote back). */
  async vote(userId: string, postId: string, optionIds: string[]): Promise<PollResponse> {
    await this.posts.assertReadable(userId, postId);
    const chosen = [...new Set(optionIds)];

    return this.prisma.$transaction(async (tx) => {
      const poll = await tx.poll.findUnique({
        where: { postId },
        select: { id: true, allowMultiple: true, options: { select: { id: true } } },
      });
      if (!poll)
        throw new NotFoundException({ code: 'poll_not_found', message: 'This post has no poll.' });
      const valid = new Set(poll.options.map((o) => o.id));
      if (chosen.some((id) => !valid.has(id)) || (!poll.allowMultiple && chosen.length > 1))
        throw new BadRequestException({
          code: 'invalid_vote',
          message: 'Choose from the options of this poll.',
        });

      // Votes on one poll take turns, so "what did I vote before" and the counters always agree.
      await tx.$queryRaw`SELECT 1 FROM "polls" WHERE "id" = ${poll.id}::uuid FOR UPDATE`;
      const mine = await tx.pollVote.findMany({
        where: { userId, option: { pollId: poll.id } },
        select: { optionId: true },
      });
      const before = new Set(mine.map((v) => v.optionId));
      const removed = [...before].filter((id) => !chosen.includes(id));
      const added = chosen.filter((id) => !before.has(id));

      if (removed.length > 0) {
        await tx.pollVote.deleteMany({ where: { userId, optionId: { in: removed } } });
        await tx.pollOption.updateMany({
          where: { id: { in: removed } },
          data: { voteCount: { decrement: 1 } },
        });
      }
      if (added.length > 0) {
        await tx.pollVote.createMany({ data: added.map((optionId) => ({ optionId, userId })) });
        await tx.pollOption.updateMany({
          where: { id: { in: added } },
          data: { voteCount: { increment: 1 } },
        });
      }

      const fresh = await tx.poll.findUniqueOrThrow({
        where: { id: poll.id },
        select: postSelect.poll.select,
      });
      return toPoll(fresh, new Set(chosen));
    });
  }
}
