import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { z } from 'zod';
import { decodeCursor, encodeCursor } from '../../common/pagination/keyset.js';
import type { Page } from '../../common/pagination/pagination.js';
import type { Prisma } from '../../generated/prisma/client.js';
import { PrismaService } from '../../infrastructure/prisma/prisma.service.js';
import type { AllowedImageType } from '../../infrastructure/storage/object-storage.js';
import { CirclesService } from '../circles/circles.service.js';
import { UserSummaryService } from '../directory/user-summary.service.js';
import { BlocksService } from '../friends/blocks.service.js';
import { ImageUploadsService } from '../uploads/image-uploads.service.js';
import { type PostRow, postSelect, toPost } from './posts.mapper.js';
import {
  type CreatePostInput,
  type FeedQuery,
  IMAGE_FOLDERS,
  type MinePostsQuery,
  type PostResponse,
} from './posts.schemas.js';

/** How far back "Recommended" looks for popular posts before it continues with the older ones. */
const RECOMMENDED_WINDOW_MS = 30 * 86_400_000;

const latestCursor = z.object({ t: z.iso.datetime(), i: z.uuid() });
const recommendedCursor = z.discriminatedUnion('p', [
  z.object({ p: z.literal('top'), l: z.number().int().min(0), i: z.uuid() }),
  z.object({ p: z.literal('old'), t: z.iso.datetime(), i: z.uuid() }),
]);

type PageQuery = Pick<FeedQuery, 'cursor' | 'limit'>;

const notFound = () =>
  new NotFoundException({ code: 'post_not_found', message: 'This post was not found.' });
const membersOnly = () =>
  new ForbiddenException({
    code: 'members_only',
    message: 'Only members of this circle can see its posts.',
  });

const olderThan = (t: string, i: string): Prisma.PostWhereInput => ({
  OR: [{ createdAt: { lt: new Date(t) } }, { createdAt: new Date(t), id: { lt: i } }],
});

@Injectable()
export class PostsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly summaries: UserSummaryService,
    private readonly blocks: BlocksService,
    private readonly circles: CirclesService,
    private readonly uploads: ImageUploadsService,
  ) {}

  imageTicket(
    userId: string,
    purpose: keyof typeof IMAGE_FOLDERS,
    contentType: AllowedImageType,
    sizeBytes: number,
  ) {
    return this.uploads.createTicket(userId, IMAGE_FOLDERS[purpose], contentType, sizeBytes);
  }

  async create(userId: string, input: CreatePostInput): Promise<PostResponse> {
    if (input.circleId) {
      const access = await this.circles.postAccess(userId, input.circleId);
      if (!access.canPost)
        throw new ForbiddenException({
          code: 'not_a_member',
          message: 'Join this circle to post in it.',
        });
    }
    const imageKey = input.imageKey
      ? await this.uploads.verify(userId, IMAGE_FOLDERS.post, input.imageKey)
      : null;
    const { cityId } = await this.prisma.user.findUniqueOrThrow({
      where: { id: userId },
      select: { cityId: true },
    });

    // One statement with nested writes: the post, its picture and its poll appear together or not at all.
    const row = await this.prisma.post.create({
      data: {
        authorId: userId,
        communityId: input.circleId ?? null,
        cityId,
        body: input.body,
        isAnonymous: input.isAnonymous,
        // A circle's posts belong to the circle; "global" is only about the activity feed.
        isGlobal: input.isGlobal && !input.circleId,
        images: imageKey ? { create: { key: imageKey, position: 0 } } : undefined,
        poll: input.poll
          ? {
              create: {
                allowMultiple: input.poll.allowMultiple,
                options: {
                  create: input.poll.options.map((text, position) => ({ text, position })),
                },
              },
            }
          : undefined,
      },
      select: postSelect,
    });
    return (await this.present(userId, [row]))[0]!;
  }

  async get(viewerId: string, postId: string): Promise<PostResponse> {
    await this.assertReadable(viewerId, postId);
    const row = await this.prisma.post.findUnique({ where: { id: postId }, select: postSelect });
    if (!row) throw notFound();
    return (await this.present(viewerId, [row]))[0]!;
  }

  async remove(userId: string, postId: string): Promise<void> {
    const removed = await this.prisma.post.updateMany({
      where: { id: postId, authorId: userId, deletedAt: null },
      data: { deletedAt: new Date() },
    });
    if (removed.count === 0) throw notFound();
  }

  /**
   * The one visibility check for a single post, shared by likes, votes, comments and reports.
   * Returns what those actions need to know about it.
   */
  async assertReadable(viewerId: string, postId: string) {
    const post = await this.prisma.post.findFirst({
      where: { id: postId, deletedAt: null, author: { status: 'ACTIVE' } },
      select: { id: true, authorId: true, communityId: true, isAnonymous: true },
    });
    if (!post) throw notFound();
    // Blocking never hides an anonymous post: if it did, blocking someone would reveal what they wrote.
    if (
      !post.isAnonymous &&
      post.authorId !== viewerId &&
      (await this.blocks.isBlockedEitherWay(viewerId, post.authorId))
    )
      throw notFound();
    if (post.communityId) {
      const access = await this.circles.postAccess(viewerId, post.communityId);
      if (!access.canRead) throw membersOnly();
    }
    return post;
  }

  /** As `assertReadable`, and it must be somebody else's post. */
  async assertReportable(userId: string, postId: string): Promise<void> {
    const post = await this.assertReadable(userId, postId);
    if (post.authorId === userId)
      throw new BadRequestException({
        code: 'cannot_report_self',
        message: 'You cannot report your own post.',
      });
  }

  // ── Feeds ───────────────────────────────────────────────────────────────────────

  async feed(viewerId: string, query: FeedQuery): Promise<Page<PostResponse>> {
    const scope = await this.scopeFor(viewerId, query);
    return query.sort === 'recommended'
      ? this.recommended(viewerId, scope, query)
      : this.latest(viewerId, scope, query);
  }

  /** Which posts belong in this feed for this person, before any ordering. */
  private async scopeFor(viewerId: string, query: FeedQuery): Promise<Prisma.PostWhereInput[]> {
    const scope: Prisma.PostWhereInput[] = [
      { deletedAt: null, author: { status: 'ACTIVE' } },
      { OR: [{ isAnonymous: true }, { author: this.blocks.visibleTo(viewerId) }] },
    ];
    if (query.circleId) {
      const access = await this.circles.postAccess(viewerId, query.circleId);
      if (!access.canRead) throw membersOnly();
      return [...scope, { communityId: query.circleId }];
    }
    const { cityId } = await this.prisma.user.findUniqueOrThrow({
      where: { id: viewerId },
      select: { cityId: true },
    });
    const places: Prisma.PostWhereInput[] = [
      ...(cityId ? [{ cityId }] : []),
      ...(query.global || !cityId ? [{ isGlobal: true }] : []),
    ];
    return [...scope, { communityId: null }, { OR: places }];
  }

  private async latest(viewerId: string, scope: Prisma.PostWhereInput[], query: FeedQuery) {
    const after = query.cursor ? decodeCursor(query.cursor, latestCursor) : null;
    const rows = await this.prisma.post.findMany({
      where: { AND: [...scope, ...(after ? [olderThan(after.t, after.i)] : [])] },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: query.limit + 1,
      select: postSelect,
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

  /** The most liked posts of the last month first, then everything older, newest first. */
  private async recommended(viewerId: string, scope: Prisma.PostWhereInput[], query: FeedQuery) {
    const cursor = query.cursor ? decodeCursor(query.cursor, recommendedCursor) : null;
    const since = new Date(Date.now() - RECOMMENDED_WINDOW_MS);
    const wanted = query.limit + 1;
    const rows: Array<{ row: PostRow; phase: 'top' | 'old' }> = [];

    if (cursor?.p !== 'old') {
      const below: Prisma.PostWhereInput[] = cursor
        ? [{ OR: [{ likeCount: { lt: cursor.l } }, { likeCount: cursor.l, id: { lt: cursor.i } }] }]
        : [];
      const found = await this.prisma.post.findMany({
        where: { AND: [...scope, { createdAt: { gte: since } }, ...below] },
        orderBy: [{ likeCount: 'desc' }, { id: 'desc' }],
        take: wanted,
        select: postSelect,
      });
      rows.push(...found.map((row) => ({ row, phase: 'top' as const })));
    }
    if (rows.length < wanted) {
      const below = cursor?.p === 'old' ? [olderThan(cursor.t, cursor.i)] : [];
      const found = await this.prisma.post.findMany({
        where: { AND: [...scope, { createdAt: { lt: since } }, ...below] },
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        take: wanted - rows.length,
        select: postSelect,
      });
      rows.push(...found.map((row) => ({ row, phase: 'old' as const })));
    }

    const slice = rows.slice(0, query.limit);
    const last = slice.at(-1);
    return {
      items: await this.present(
        viewerId,
        slice.map((s) => s.row),
      ),
      nextCursor:
        rows.length > query.limit && last
          ? encodeCursor(
              last.phase === 'top'
                ? { p: 'top', l: last.row.likeCount, i: last.row.id }
                : { p: 'old', t: last.row.createdAt.toISOString(), i: last.row.id },
            )
          : null,
    };
  }

  // ── My own things ───────────────────────────────────────────────────────────────

  /** Everything I posted and did not delete, anonymous or not, in the feed or in circles. */
  async mine(userId: string, query: MinePostsQuery): Promise<Page<PostResponse>> {
    const after = query.cursor ? decodeCursor(query.cursor, latestCursor) : null;
    const rows = await this.prisma.post.findMany({
      where: {
        authorId: userId,
        deletedAt: null,
        ...(query.in ? { communityId: query.in === 'feed' ? null : { not: null } } : {}),
        ...(after ? olderThan(after.t, after.i) : {}),
      },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: query.limit + 1,
      select: postSelect,
    });
    const slice = rows.slice(0, query.limit);
    const last = slice.at(-1);
    return {
      items: await this.present(userId, slice),
      nextCursor:
        rows.length > query.limit && last
          ? encodeCursor({ t: last.createdAt.toISOString(), i: last.id })
          : null,
    };
  }

  /** Posts I liked and can still see, most recent like first. */
  async liked(userId: string, query: PageQuery): Promise<Page<PostResponse>> {
    const after = query.cursor ? decodeCursor(query.cursor, latestCursor) : null;
    const likes = await this.prisma.postLike.findMany({
      where: {
        userId,
        ...(after
          ? {
              OR: [
                { createdAt: { lt: new Date(after.t) } },
                { createdAt: new Date(after.t), postId: { lt: after.i } },
              ],
            }
          : {}),
      },
      orderBy: [{ createdAt: 'desc' }, { postId: 'desc' }],
      take: query.limit + 1,
      select: { postId: true, createdAt: true },
    });
    const slice = likes.slice(0, query.limit);
    const ids = slice.map((like) => like.postId);
    const rows =
      ids.length === 0
        ? []
        : await this.prisma.post.findMany({
            where: {
              id: { in: ids },
              deletedAt: null,
              author: { status: 'ACTIVE' },
              AND: [
                { OR: [{ isAnonymous: true }, { author: this.blocks.visibleTo(userId) }] },
                { OR: [{ communityId: null }, { community: this.circles.readableBy(userId) }] },
              ],
            },
            select: postSelect,
          });
    const byId = new Map(rows.map((row) => [row.id, row]));
    const last = slice.at(-1);
    return {
      items: await this.present(
        userId,
        ids.flatMap((id) => {
          const row = byId.get(id);
          return row ? [row] : [];
        }),
      ),
      nextCursor:
        likes.length > query.limit && last
          ? encodeCursor({ t: last.createdAt.toISOString(), i: last.postId })
          : null,
    };
  }

  // ── Presentation ────────────────────────────────────────────────────────────────

  /** Turns rows into responses with a fixed number of queries, however many posts there are. */
  async present(viewerId: string, rows: PostRow[]): Promise<PostResponse[]> {
    if (rows.length === 0) return [];
    const postIds = rows.map((r) => r.id);
    const optionIds = rows.flatMap((r) => r.poll?.options.map((o) => o.id) ?? []);
    const named = rows.filter((r) => !r.isAnonymous || r.authorId === viewerId);
    const [people, likes, votes] = await Promise.all([
      this.summaries.summaries([...new Set(named.map((r) => r.authorId))]),
      this.prisma.postLike.findMany({
        where: { userId: viewerId, postId: { in: postIds } },
        select: { postId: true },
      }),
      optionIds.length > 0
        ? this.prisma.pollVote.findMany({
            where: { userId: viewerId, optionId: { in: optionIds } },
            select: { optionId: true },
          })
        : Promise.resolve([]),
    ]);
    const liked = new Set(likes.map((l) => l.postId));
    const votedFor = new Set(votes.map((v) => v.optionId));
    const now = Date.now();
    return Promise.all(
      rows.map(async (row) =>
        toPost(row, {
          viewerId,
          people,
          imageUrls: await Promise.all(row.images.map((image) => this.uploads.url(image.key))),
          likedByMe: liked.has(row.id),
          votedFor,
          now,
        }),
      ),
    );
  }
}
