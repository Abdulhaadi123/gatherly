import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { z } from 'zod';
import { decodeCursor, encodeCursor } from '../../common/pagination/keyset.js';
import type { Page } from '../../common/pagination/pagination.js';
import { PrismaService } from '../../infrastructure/prisma/prisma.service.js';
import { UserSummaryService } from '../directory/user-summary.service.js';
import { BlocksService } from '../friends/blocks.service.js';
import { ReportsService } from '../friends/reports.service.js';
import { NotificationsService } from '../notifications/notifications.service.js';
import { ImageUploadsService } from '../uploads/image-uploads.service.js';
import { removeReplies, visibleComment } from './comment-thread.js';
import { type CommentRow, commentSelect, toComment } from './posts.mapper.js';
import { PostsService } from './posts.service.js';
import {
  type CommentListQuery,
  type CommentResponse,
  type CreateCommentInput,
  IMAGE_FOLDERS,
} from './posts.schemas.js';

const cursorSchema = z.object({ t: z.iso.datetime(), i: z.uuid() });

const notFound = () =>
  new NotFoundException({ code: 'comment_not_found', message: 'This comment was not found.' });

@Injectable()
export class CommentsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly posts: PostsService,
    private readonly summaries: UserSummaryService,
    private readonly blocks: BlocksService,
    private readonly reports: ReportsService,
    private readonly notifications: NotificationsService,
    private readonly uploads: ImageUploadsService,
  ) {}

  /** Oldest first, like a conversation: the post's comments, or the replies to one of them. */
  async list(
    viewerId: string,
    postId: string,
    query: CommentListQuery,
  ): Promise<Page<CommentResponse>> {
    await this.posts.assertReadable(viewerId, postId);
    const after = query.cursor ? decodeCursor(query.cursor, cursorSchema) : null;
    const rows = await this.prisma.comment.findMany({
      where: {
        AND: [
          { postId, parentId: query.parentId ?? null },
          visibleComment(viewerId, this.blocks),
          ...(after
            ? [
                {
                  OR: [
                    { createdAt: { gt: new Date(after.t) } },
                    { createdAt: new Date(after.t), id: { gt: after.i } },
                  ],
                },
              ]
            : []),
        ],
      },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      take: query.limit + 1,
      select: commentSelect,
    });
    const slice = rows.slice(0, query.limit);
    const last = slice.at(-1);
    return {
      items: await this.present(viewerId, slice),
      nextCursor:
        rows.length > query.limit && last
          ? encodeCursor({ t: last.createdAt.toISOString(), i: last.id })
          : null,
    };
  }

  async add(userId: string, postId: string, input: CreateCommentInput): Promise<CommentResponse> {
    const post = await this.posts.assertReadable(userId, postId);
    const imageKey = input.imageKey
      ? await this.uploads.verify(userId, IMAGE_FOLDERS.comment, input.imageKey)
      : null;

    const parent = input.parentId ? await this.threadOf(userId, postId, input.parentId) : null;

    const row = await this.prisma.$transaction(async (tx) => {
      if (parent) {
        // Holds the thread while the reply goes in, so it cannot be removed underneath us.
        const open = await tx.$queryRaw<unknown[]>`
          SELECT 1 FROM "comments"
          WHERE "id" = ${parent.threadId}::uuid AND "deletedAt" IS NULL FOR SHARE`;
        if (open.length === 0) throw notFound();
      }
      const created = await tx.comment.create({
        data: {
          postId,
          parentId: parent?.threadId,
          authorId: userId,
          body: input.body,
          isAnonymous: input.isAnonymous,
          imageKey,
        },
        select: commentSelect,
      });
      await tx.post.update({
        where: { id: postId },
        data: { commentCount: { increment: 1 } },
        select: { id: true },
      });
      return created;
    });

    const [comment] = await this.present(userId, [row]);
    const route = `/posts/${postId}`;
    const answered = parent && parent.authorId !== userId ? parent.authorId : null;
    if (answered) await this.tell(answered, 'post_reply', route, comment!);
    // The post's author hears once, even when the reply was to them.
    if (post.authorId !== userId && post.authorId !== answered)
      await this.tell(post.authorId, 'post_comment', route, comment!);
    return comment!;
  }

  async remove(userId: string, postId: string, commentId: string): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      const removed = await tx.comment.updateMany({
        where: { id: commentId, postId, authorId: userId, deletedAt: null },
        data: { deletedAt: new Date() },
      });
      if (removed.count === 0) throw notFound();
      await removeReplies(tx, commentId, postId);
    });
  }

  async report(
    userId: string,
    postId: string,
    commentId: string,
    reason: string,
    details?: string,
  ): Promise<void> {
    await this.posts.assertReadable(userId, postId);
    const comment = await this.prisma.comment.findFirst({
      where: { id: commentId, postId, deletedAt: null },
      select: { authorId: true },
    });
    if (!comment) throw notFound();
    if (comment.authorId === userId)
      throw new BadRequestException({
        code: 'cannot_report_self',
        message: 'You cannot report your own comment.',
      });
    await this.reports.file(userId, 'COMMENT', commentId, reason, details);
  }

  /** The comment being answered: whose it is, and the top comment its thread hangs from. */
  private async threadOf(viewerId: string, postId: string, commentId: string) {
    const comment = await this.prisma.comment.findFirst({
      where: { AND: [{ id: commentId, postId }, visibleComment(viewerId, this.blocks)] },
      select: { id: true, parentId: true, authorId: true },
    });
    if (!comment) throw notFound();
    return { threadId: comment.parentId ?? comment.id, authorId: comment.authorId };
  }

  /** A fixed number of queries for a page, however many comments it holds. */
  private async present(viewerId: string, rows: CommentRow[]): Promise<CommentResponse[]> {
    const ids = rows.map((r) => r.id);
    const named = rows.filter((r) => !r.isAnonymous || r.authorId === viewerId);
    const [people, liked, replies] = await Promise.all([
      this.summaries.summaries([...new Set(named.map((r) => r.authorId))]),
      this.prisma.commentLike.findMany({
        where: { userId: viewerId, commentId: { in: ids } },
        select: { commentId: true },
      }),
      this.prisma.comment.groupBy({
        by: ['parentId'],
        where: { AND: [{ parentId: { in: ids } }, visibleComment(viewerId, this.blocks)] },
        _count: { _all: true },
      }),
    ]);
    const likedIds = new Set(liked.map((l) => l.commentId));
    const replyCounts = new Map(replies.map((r) => [r.parentId, r._count._all]));
    return Promise.all(
      rows.map(async (row) =>
        toComment(row, {
          viewerId,
          people,
          imageUrl: row.imageKey ? await this.uploads.url(row.imageKey) : null,
          likedByMe: likedIds.has(row.id),
          replyCount: replyCounts.get(row.id) ?? 0,
        }),
      ),
    );
  }

  private async tell(
    personId: string,
    type: 'post_comment' | 'post_reply',
    route: string,
    comment: CommentResponse,
  ) {
    if (comment.isAnonymous || !comment.author)
      return this.notifications.notifySafely(personId, {
        type: `${type}_anonymous`,
        data: { route },
      });
    // Someone the person has a block with must not reach them through a notification either.
    if (await this.blocks.isBlockedEitherWay(personId, comment.author.id)) return;
    return this.notifications.notifySafely(personId, {
      type,
      data: { route, person: comment.author.displayName },
    });
  }
}
