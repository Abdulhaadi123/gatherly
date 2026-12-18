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

  /** Oldest first, like a conversation. */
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
          { postId, deletedAt: null, author: { status: 'ACTIVE' } },
          // As with posts, a block hides named comments only; hiding anonymous ones would unmask them.
          { OR: [{ isAnonymous: true }, { author: this.blocks.visibleTo(viewerId) }] },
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

    const [row] = await this.prisma.$transaction([
      this.prisma.comment.create({
        data: {
          postId,
          authorId: userId,
          body: input.body,
          isAnonymous: input.isAnonymous,
          imageKey,
        },
        select: commentSelect,
      }),
      this.prisma.post.update({
        where: { id: postId },
        data: { commentCount: { increment: 1 } },
        select: { id: true },
      }),
    ]);

    const [comment] = await this.present(userId, [row]);
    if (post.authorId !== userId) await this.tellAuthor(post.authorId, postId, comment!);
    return comment!;
  }

  async remove(userId: string, postId: string, commentId: string): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      const removed = await tx.comment.updateMany({
        where: { id: commentId, postId, authorId: userId, deletedAt: null },
        data: { deletedAt: new Date() },
      });
      if (removed.count === 0) throw notFound();
      await tx.post.update({
        where: { id: postId },
        data: { commentCount: { decrement: 1 } },
        select: { id: true },
      });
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

  private async present(viewerId: string, rows: CommentRow[]): Promise<CommentResponse[]> {
    const named = rows.filter((r) => !r.isAnonymous || r.authorId === viewerId);
    const people = await this.summaries.summaries([...new Set(named.map((r) => r.authorId))]);
    return Promise.all(
      rows.map(async (row) =>
        toComment(row, {
          viewerId,
          people,
          imageUrl: row.imageKey ? await this.uploads.url(row.imageKey) : null,
        }),
      ),
    );
  }

  private async tellAuthor(authorId: string, postId: string, comment: CommentResponse) {
    const route = `/posts/${postId}`;
    if (comment.isAnonymous || !comment.author)
      return this.notifications.notifySafely(authorId, {
        type: 'post_comment_anonymous',
        data: { route },
      });
    // Someone the author has a block with must not reach them through a notification either.
    if (await this.blocks.isBlockedEitherWay(authorId, comment.author.id)) return;
    return this.notifications.notifySafely(authorId, {
      type: 'post_comment',
      data: { route, person: comment.author.displayName },
    });
  }
}
