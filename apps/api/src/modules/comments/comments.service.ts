import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { z } from 'zod';
import { decodeCursor, encodeCursor } from '../../common/pagination/keyset.js';
import { type CursorQuery, type Page, toPage } from '../../common/pagination/pagination.js';
import { PrismaService } from '../../infrastructure/prisma/prisma.service.js';
import { UserSummaryService } from '../directory/user-summary.service.js';
import { BlocksService } from '../friends/blocks.service.js';
import { ReportsService } from '../friends/reports.service.js';
import { NotificationsService } from '../notifications/notifications.service.js';
import { ImageUploadsService } from '../uploads/image-uploads.service.js';
import { ParticipationService } from '../plans/participation.service.js';
import { PlanProgressService } from '../plans/plan-progress.service.js';
import { PlanReplyMailService } from '../plans/plan-reply-mail.service.js';
import { PlansService } from '../plans/plans.service.js';
import { IMAGE_FOLDERS } from '../posts/posts.schemas.js';
import { PostsService } from '../posts/posts.service.js';
import {
  changeCount,
  type CommentTarget,
  removeReplies,
  visibleComment,
} from './comment-target.js';
import { type CommentRow, commentSelect, toComment } from './comments.mapper.js';
import type {
  CommentListQuery,
  CommentResponse,
  CreateCommentInput,
  MyComment,
} from './comments.schemas.js';

const cursorSchema = z.object({ t: z.iso.datetime(), i: z.uuid() });

const notFound = () =>
  new NotFoundException({ code: 'comment_not_found', message: 'This comment was not found.' });

/** Who a comment is announced to, and where its notification leads. */
interface Conversation {
  /** Null when its author deleted the post and it stayed for the answers. */
  ownerId: string | null;
  route: string;
  /** Set when the conversation is about a plan. */
  plan: { id: string; title: string; isOver: boolean; isOpen: boolean } | null;
}

/** Comments, their replies and their likes, under posts and under plans. */
@Injectable()
export class CommentsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly posts: PostsService,
    private readonly plans: PlansService,
    private readonly replyMail: PlanReplyMailService,
    private readonly participation: ParticipationService,
    private readonly progress: PlanProgressService,
    private readonly summaries: UserSummaryService,
    private readonly blocks: BlocksService,
    private readonly reports: ReportsService,
    private readonly notifications: NotificationsService,
    private readonly uploads: ImageUploadsService,
  ) {}

  /** Oldest first, like a conversation: the comments themselves, or the replies to one of them. */
  async list(
    viewerId: string,
    target: CommentTarget,
    query: CommentListQuery,
  ): Promise<Page<CommentResponse>> {
    await this.open(viewerId, target);
    const after = query.cursor ? decodeCursor(query.cursor, cursorSchema) : null;
    const rows = await this.prisma.comment.findMany({
      where: {
        AND: [
          { ...target, parentId: query.parentId ?? null },
          visibleComment(viewerId, this.blocks),
          ...(after
            ? [
                {
                  createdAt: { gte: new Date(after.t) },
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

  /**
   * What I wrote, newest first, anonymous ones included. Only under posts and plans I can still open:
   * not removed, not from someone behind a block, not inside a members-only circle I have left.
   */
  mine(userId: string, query: CursorQuery): Promise<Page<MyComment>> {
    return this.written(userId, { authorId: userId }, query);
  }

  /** What somebody else wrote under their own name, where this person can read it too. */
  by(viewerId: string, authorId: string, query: CursorQuery): Promise<Page<MyComment>> {
    return this.written(viewerId, { authorId, isAnonymous: false }, query);
  }

  private async written(
    viewerId: string,
    which: { authorId: string; isAnonymous?: false },
    query: CursorQuery,
  ): Promise<Page<MyComment>> {
    const rows = await this.prisma.comment.findMany({
      where: {
        ...which,
        deletedAt: null,
        // Ids are time ordered (UUID v7), so "older" is "smaller", even if the cursor row is gone.
        ...(query.cursor ? { id: { lt: query.cursor } } : {}),
        OR: [{ post: this.posts.openTo(viewerId) }, { plan: this.plans.openTo(viewerId) }],
      },
      orderBy: { id: 'desc' },
      take: query.limit + 1,
      select: {
        id: true,
        postId: true,
        planId: true,
        body: true,
        imageKey: true,
        gifUrl: true,
        createdAt: true,
        post: { select: { body: true, community: { select: { name: true } } } },
        plan: { select: { title: true, community: { select: { name: true } } } },
      },
    });
    return toPage(rows, query.limit, (row) => ({
      id: row.id,
      postId: row.postId,
      planId: row.planId,
      body: row.body,
      hasImage: row.imageKey !== null || row.gifUrl !== null,
      createdAt: row.createdAt.toISOString(),
      snippet: (row.post?.body ?? row.plan?.title ?? '').slice(0, 120),
      circleName: (row.post ?? row.plan)?.community?.name ?? null,
    }));
  }

  async add(
    userId: string,
    target: CommentTarget,
    input: CreateCommentInput,
  ): Promise<CommentResponse> {
    const conversation = await this.open(userId, target);
    if (conversation.plan?.isOver)
      throw new ConflictException({ code: 'plan_over', message: 'This plan is over.' });
    const imageKey = input.imageKey
      ? await this.uploads.verify(userId, IMAGE_FOLDERS.comment, input.imageKey)
      : null;

    const parent = input.parentId ? await this.threadOf(userId, target, input.parentId) : null;

    const { row, asked } = await this.prisma.$transaction(async (tx) => {
      if (parent) {
        // Holds the thread while the reply goes in, so it cannot be removed underneath us.
        const open = await tx.$queryRaw<unknown[]>`
          SELECT 1 FROM "comments"
          WHERE "id" = ${parent.threadId}::uuid AND "deletedAt" IS NULL FOR SHARE`;
        if (open.length === 0) throw notFound();
      }
      const created = await tx.comment.create({
        data: {
          ...target,
          parentId: parent?.threadId,
          authorId: userId,
          body: input.body,
          isAnonymous: input.isAnonymous ?? false,
          imageKey,
          // One picture per comment: an own photo wins over a GIF.
          gifUrl: imageKey ? null : input.gifUrl,
        },
        select: commentSelect,
      });
      await changeCount(tx, target, 1);
      // Writing under somebody's plan is how one asks to join it; an answer inside a thread is only talk.
      const asked =
        conversation.plan?.isOpen === true &&
        conversation.ownerId !== userId &&
        !parent &&
        (await this.participation.ask(userId, conversation.plan.id, tx));
      return { row: created, asked };
    });

    const [comment] = await this.present(userId, [row]);
    await this.announce(userId, conversation, parent?.authorId ?? null, comment!, asked);
    if (conversation.plan && conversation.ownerId !== userId && !parent)
      await this.progress.countSafely(userId);
    return comment!;
  }

  async remove(userId: string, target: CommentTarget, commentId: string): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      const removed = await tx.comment.updateMany({
        where: { id: commentId, ...target, authorId: userId, deletedAt: null },
        data: { deletedAt: new Date() },
      });
      if (removed.count === 0) throw notFound();
      await removeReplies(tx, commentId, target);
    });
  }

  async report(
    userId: string,
    target: CommentTarget,
    commentId: string,
    reason: string,
    details?: string,
  ): Promise<void> {
    await this.open(userId, target);
    const comment = await this.prisma.comment.findFirst({
      where: { id: commentId, ...target, deletedAt: null },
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

  /** Likes or unlikes a comment. Repeating either changes nothing. */
  async like(userId: string, target: CommentTarget, commentId: string, liked: boolean) {
    await this.open(userId, target);
    const comment = await this.prisma.comment.findFirst({
      where: { AND: [{ id: commentId, ...target }, visibleComment(userId, this.blocks)] },
      select: { id: true },
    });
    if (!comment) throw notFound();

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

  /** The one check that this person may be in this conversation at all. */
  private async open(userId: string, target: CommentTarget): Promise<Conversation> {
    if ('postId' in target) {
      const post = await this.posts.assertReadable(userId, target.postId);
      // Whoever deleted their post does not hear about it any more.
      const ownerId = post.authorLeftAt ? null : post.authorId;
      return { ownerId, route: `/posts/${target.postId}`, plan: null };
    }
    const plan = await this.plans.assertVisible(userId, target.planId);
    const isOver = plan.status !== 'ACTIVE' || plan.expiresAt.getTime() <= Date.now();
    return {
      ownerId: plan.authorId,
      route: `/plans/${plan.id}`,
      plan: {
        id: plan.id,
        title: plan.title,
        isOver,
        isOpen: !isOver && plan.closedAt === null,
      },
    };
  }

  /** The comment being answered: whose it is, and the top comment its thread hangs from. */
  private async threadOf(viewerId: string, target: CommentTarget, commentId: string) {
    const comment = await this.prisma.comment.findFirst({
      where: { AND: [{ id: commentId, ...target }, visibleComment(viewerId, this.blocks)] },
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
          imageUrl: row.imageKey ? await this.uploads.url(row.imageKey) : row.gifUrl,
          likedByMe: likedIds.has(row.id),
          replyCount: replyCounts.get(row.id) ?? 0,
        }),
      ),
    );
  }

  /** Tells the person who was answered, and the owner of the post or plan (once, if they are the same). */
  private async announce(
    writerId: string,
    { ownerId, route, plan }: Conversation,
    parentAuthorId: string | null,
    comment: CommentResponse,
    asked: boolean,
  ): Promise<void> {
    const about = plan ? 'plan' : 'post';
    const data = { route, ...(plan ? { name: plan.title } : {}) };
    const answered = parentAuthorId !== writerId ? parentAuthorId : null;
    if (answered) await this.tell(answered, `${about}_reply`, data, comment);
    if (!ownerId || ownerId === writerId || ownerId === answered) return;
    await this.tell(ownerId, asked ? 'plan_join_request' : `${about}_comment`, data, comment);
    if (plan && comment.author)
      this.replyMail.send({
        kind: asked ? 'join' : 'comment',
        planId: plan.id,
        authorId: ownerId,
        plan: plan.title,
        person: comment.author.displayName,
      });
  }

  private async tell(
    personId: string,
    type: string,
    data: { route: string; name?: string },
    comment: CommentResponse,
  ): Promise<void> {
    if (comment.isAnonymous || !comment.author)
      return this.notifications.notifySafely(personId, { type: `${type}_anonymous`, data });
    // Someone the person has a block with must not reach them through a notification either.
    if (await this.blocks.isBlockedEitherWay(personId, comment.author.id)) return;
    return this.notifications.notifySafely(personId, {
      type,
      data: { ...data, person: comment.author.displayName },
    });
  }
}
