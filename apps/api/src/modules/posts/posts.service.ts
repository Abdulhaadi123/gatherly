import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { z } from 'zod';
import { decodeCursor, encodeCursor } from '../../common/pagination/keyset.js';
import type { Page } from '../../common/pagination/pagination.js';
import { inOrder } from '../../common/prisma/in-order.js';
import { Prisma } from '../../generated/prisma/client.js';
import { PrismaService } from '../../infrastructure/prisma/prisma.service.js';
import type { AllowedImageType } from '../../infrastructure/storage/object-storage.js';
import { CirclesService } from '../circles/circles.service.js';
import { UserSummaryService } from '../directory/user-summary.service.js';
import { BlocksService } from '../friends/blocks.service.js';
import type { AllowedVideoType } from '../../infrastructure/storage/object-storage.js';
import { ImageUploadsService } from '../uploads/image-uploads.service.js';
import { VideoUploadsService } from '../uploads/video-uploads.service.js';
import { LinkPreviewService } from './links/link-preview.service.js';
import { isBy, type PostRow, postSelect, toPost } from './posts.mapper.js';
import {
  type CreatePostInput,
  type FeedQuery,
  IMAGE_FOLDERS,
  type MinePostsQuery,
  type PostHistory,
  type PostResponse,
  VIDEO_FOLDER,
} from './posts.schemas.js';

/** How far back "Recommended" looks for popular posts before it continues with the older ones. */
const RECOMMENDED_WINDOW_MS = 30 * 86_400_000;

/** Earlier versions of one post that are listed. */
const MAX_VERSIONS = 100;

/** Posts looked at for each one shown, before leaving out authors this person does not see. */
const SPARE = 3;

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

// The first line says nothing new to us, but tells the database where in its index to start.
const olderThan = (t: string, i: string): Prisma.PostWhereInput => ({
  createdAt: { lte: new Date(t) },
  OR: [{ createdAt: { lt: new Date(t) } }, { createdAt: new Date(t), id: { lt: i } }],
});

const lessLikedThan = (l: number, i: string): Prisma.PostWhereInput => ({
  likeCount: { lte: l },
  OR: [{ likeCount: { lt: l } }, { likeCount: l, id: { lt: i } }],
});

interface FeedScope {
  /** True for every post of the feed. */
  every: Prisma.PostWhereInput[];
  /** Where its posts come from. A post may be in more than one. */
  sources: Prisma.PostWhereInput[];
  /** One more source: the circles this person is in. */
  circleIds: string[];
}

/** Which stretch of its order a feed reads: back from a moment, or the popular ones since one. */
type Reach = { before: Date } | { since: Date; atMost: number | null };

/** All it takes to know where a post stands in a feed. */
const placeSelect = { id: true, createdAt: true, likeCount: true } satisfies Prisma.PostSelect;
type Place = Prisma.PostGetPayload<{ select: typeof placeSelect }>;

// The same orders as the queries: ids are lower-case UUIDs, which compare as text as they do as UUIDs.
const highestId = (a: Place, b: Place) => (a.id < b.id ? 1 : a.id > b.id ? -1 : 0);
const newestFirst = (a: Place, b: Place) =>
  b.createdAt.getTime() - a.createdAt.getTime() || highestId(a, b);
const mostLikedFirst = (a: Place, b: Place) => b.likeCount - a.likeCount || highestId(a, b);

@Injectable()
export class PostsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly summaries: UserSummaryService,
    private readonly blocks: BlocksService,
    private readonly circles: CirclesService,
    private readonly uploads: ImageUploadsService,
    private readonly videos: VideoUploadsService,
    private readonly links: LinkPreviewService,
  ) {}

  videoTicket(userId: string, contentType: AllowedVideoType, sizeBytes: number) {
    return this.videos.createTicket(userId, VIDEO_FOLDER, contentType, sizeBytes);
  }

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
    const videoKey = input.videoKey
      ? await this.videos.verify(userId, VIDEO_FOLDER, input.videoKey)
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
        videoKey,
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
    void this.links.addTo(row.id, row.body);
    return (await this.present(userId, [row]))[0]!;
  }

  async get(viewerId: string, postId: string): Promise<PostResponse> {
    await this.assertReadable(viewerId, postId);
    const row = await this.prisma.post.findUnique({ where: { id: postId }, select: postSelect });
    if (!row) throw notFound();
    return (await this.present(viewerId, [row]))[0]!;
  }

  async update(userId: string, postId: string, body: string): Promise<PostResponse> {
    const changed = await this.prisma.$transaction(async (tx) => {
      // Two saves at once take turns, so that neither version is lost.
      await tx.$queryRaw`SELECT 1 FROM "posts" WHERE "id" = ${postId}::uuid FOR UPDATE`;
      const before = await tx.post.findFirst({
        where: {
          id: postId,
          authorId: userId,
          authorLeftAt: null,
          deletedAt: null,
          // Something has to be left to look at.
          ...(body
            ? {}
            : {
                OR: [
                  { images: { some: {} } },
                  { videoKey: { not: null } },
                  { poll: { isNot: null } },
                ],
              }),
        },
        select: { body: true, createdAt: true, editedAt: true },
      });
      if (!before) throw notFound();
      if (before.body === body) return false;
      await tx.postVersion.create({
        data: { postId, body: before.body, writtenAt: before.editedAt ?? before.createdAt },
        select: { id: true },
      });
      await tx.post.update({
        where: { id: postId },
        // The card belonged to the link that was there before.
        data: { body, editedAt: new Date(), linkPreview: Prisma.DbNull },
        select: { id: true },
      });
      return true;
    });
    if (changed) void this.links.addTo(postId, body);
    return this.get(userId, postId);
  }

  /** Everything a post has said. Whoever may read the post may read this. */
  async history(viewerId: string, postId: string): Promise<PostHistory> {
    await this.assertReadable(viewerId, postId);
    const { versions, ...post } = await this.prisma.post.findUniqueOrThrow({
      where: { id: postId },
      select: {
        body: true,
        createdAt: true,
        editedAt: true,
        authorLeftAt: true,
        versions: {
          orderBy: [{ writtenAt: 'asc' }, { id: 'asc' }],
          take: MAX_VERSIONS,
          select: { body: true, writtenAt: true },
        },
      },
    });
    const earlier = post.authorLeftAt ? [] : versions;
    return {
      items: [...earlier, { body: post.body, writtenAt: post.editedAt ?? post.createdAt }].map(
        (version) => ({ ...version, writtenAt: version.writtenAt.toISOString() }),
      ),
    };
  }

  /**
   * By its author, or by somebody who runs the circle it is in. When people have answered it, the
   * author's post stays for them, without the name and the pictures.
   */
  async remove(userId: string, postId: string): Promise<void> {
    const mine = { id: postId, authorId: userId, authorLeftAt: null, deletedAt: null };
    const deleted = await this.prisma.post.updateMany({
      where: { ...mine, commentCount: 0 },
      data: { deletedAt: new Date() },
    });
    if (deleted.count > 0) return;
    const left = await this.prisma.post.updateMany({
      where: mine,
      data: { authorLeftAt: new Date(), isAnonymous: true, pinnedAt: null, linkedEventId: null },
    });
    if (left.count > 0) return;

    const runsIt: Prisma.CommunityMemberWhereInput = {
      userId,
      status: 'ACTIVE',
      role: { in: ['ADMIN', 'OWNER'] },
    };
    const removed = await this.prisma.post.updateMany({
      where: { id: postId, deletedAt: null, community: { members: { some: runsIt } } },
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
      select: {
        id: true,
        authorId: true,
        authorLeftAt: true,
        communityId: true,
        isAnonymous: true,
      },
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

  /** Every post this person may open now, as a filter: the same rule as `assertReadable`. */
  openTo(viewerId: string): Prisma.PostWhereInput {
    return {
      deletedAt: null,
      author: { status: 'ACTIVE' },
      AND: [
        { OR: [{ isAnonymous: true }, { author: this.blocks.visibleTo(viewerId) }] },
        { OR: [{ communityId: null }, { community: this.circles.readableBy(viewerId) }] },
      ],
    };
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
    const pinned = query.global && !query.circleId ? await this.pinned(scope) : null;
    // It is on top of the first page, so it is left out of its own place further down.
    if (pinned) scope.every.push({ id: { not: pinned.id } });
    const page = await (query.sort === 'recommended'
      ? this.recommended(viewerId, scope, query)
      : this.latest(viewerId, scope, query));
    if (!pinned || query.cursor) return page;
    const [top] = await this.present(viewerId, [pinned]);
    return { ...page, items: [{ ...top!, isPinned: true }, ...page.items] };
  }

  /** What the team keeps on top of "Global posts", unless this person cannot see it. */
  private pinned({ every }: FeedScope): Promise<PostRow | null> {
    return this.prisma.post.findFirst({
      where: { AND: [...every, { isGlobal: true, pinnedAt: { not: null } }] },
      orderBy: { pinnedAt: 'desc' },
      select: postSelect,
    });
  }

  /** Which posts belong in this feed for this person, before any ordering. */
  private async scopeFor(viewerId: string, query: FeedQuery): Promise<FeedScope> {
    const every: Prisma.PostWhereInput[] = [
      { deletedAt: null, author: { status: 'ACTIVE' } },
      { OR: [{ isAnonymous: true }, { author: this.blocks.visibleTo(viewerId) }] },
    ];
    if (query.circleId) {
      const access = await this.circles.postAccess(viewerId, query.circleId);
      if (!access.canRead) throw membersOnly();
      return { every, sources: [{ communityId: query.circleId }], circleIds: [] };
    }
    const [{ cityId }, myCircles] = await Promise.all([
      this.prisma.user.findUniqueOrThrow({ where: { id: viewerId }, select: { cityId: true } }),
      this.circles.joinedIds(viewerId),
    ]);
    return {
      every,
      sources: [
        ...(cityId
          ? [
              {
                cityId,
                OR: [{ communityId: null }, { community: this.circles.readableBy(viewerId) }],
              },
            ]
          : []),
        ...(query.global || !cityId ? [{ isGlobal: true }] : []),
      ],
      circleIds: myCircles,
    };
  }

  /**
   * The first `take` posts over all sources. Every source is read on its own, straight from its index
   * and never deeper than the page, and the results are merged here: one query with an OR over them
   * would make the database sort a whole city's posts for every page.
   *
   * Only then the posts themselves are loaded, with their pictures, polls and circles: once, and not
   * once per source for posts that never make it to the page.
   */
  private async merged(
    { every, sources, circleIds }: FeedScope,
    where: Prisma.PostWhereInput[],
    orderBy: Prisma.PostOrderByWithRelationInput[],
    before: (a: Place, b: Place) => number,
    take: number,
    reach: Reach,
  ): Promise<PostRow[]> {
    const read = (source: Prisma.PostWhereInput) =>
      this.prisma.post.findMany({
        where: { AND: [...every, source, ...where] },
        orderBy,
        take,
        select: placeSelect,
      });
    const found = await Promise.all([
      ...sources.map(read),
      ...(circleIds.length > 0 ? [this.fromCircles(circleIds, reach, take, read)] : []),
    ]);
    const unique = new Map(found.flat().map((place) => [place.id, place]));
    return this.load([...unique.values()].sort(before).slice(0, take));
  }

  private async load(places: { id: string }[]): Promise<PostRow[]> {
    if (places.length === 0) return [];
    const ids = places.map((place) => place.id);
    return inOrder(
      ids,
      await this.prisma.post.findMany({ where: { id: { in: ids } }, select: postSelect }),
    );
  }

  /**
   * Posts of many circles in one order. No index has them in it, so the database would sort everything
   * ever posted in all of them. The first few of each circle say how far a page can reach, and only
   * that stretch is read.
   */
  private async fromCircles(
    circleIds: string[],
    reach: Reach,
    take: number,
    read: (source: Prisma.PostWhereInput) => Promise<Place[]>,
  ): Promise<Place[]> {
    const theirs: Prisma.PostWhereInput = { communityId: { in: circleIds } };
    if (circleIds.length === 1) return read(theirs);
    const enough = take * SPARE;
    const stretch =
      'before' in reach
        ? await this.newestReach(circleIds, reach.before, enough)
        : await this.likedReach(circleIds, reach, enough);
    if (!stretch) return read(theirs);
    const rows = await read({ ...theirs, ...stretch });
    // More of them than usual are by people this person does not see: read on.
    return rows.length === take ? rows : read(theirs);
  }

  private async newestReach(circleIds: string[], before: Date, enough: number) {
    const [oldest] = await this.prisma.$queryRaw<{ createdAt: Date }[]>`
      SELECT p."createdAt" FROM unnest(${circleIds}::uuid[]) AS c("id")
      CROSS JOIN LATERAL (
        SELECT "createdAt" FROM "posts"
        WHERE "communityId" = c."id" AND "deletedAt" IS NULL AND "createdAt" <= ${before}
        ORDER BY "createdAt" DESC LIMIT ${enough}) p
      ORDER BY p."createdAt" DESC OFFSET ${enough - 1} LIMIT 1`;
    return oldest && { createdAt: { gte: oldest.createdAt } };
  }

  private async likedReach(
    circleIds: string[],
    { since, atMost }: { since: Date; atMost: number | null },
    enough: number,
  ) {
    const [least] = await this.prisma.$queryRaw<{ likeCount: number }[]>`
      SELECT p."likeCount" FROM unnest(${circleIds}::uuid[]) AS c("id")
      CROSS JOIN LATERAL (
        SELECT "likeCount" FROM "posts"
        WHERE "communityId" = c."id" AND "deletedAt" IS NULL AND "createdAt" >= ${since}
          ${atMost === null ? Prisma.empty : Prisma.sql`AND "likeCount" <= ${atMost}`}
        ORDER BY "likeCount" DESC, "id" DESC LIMIT ${enough}) p
      ORDER BY p."likeCount" DESC OFFSET ${enough - 1} LIMIT 1`;
    return least && { likeCount: { gte: least.likeCount } };
  }

  private async latest(viewerId: string, scope: FeedScope, query: FeedQuery) {
    const after = query.cursor ? decodeCursor(query.cursor, latestCursor) : null;
    const rows = await this.merged(
      scope,
      after ? [olderThan(after.t, after.i)] : [],
      [{ createdAt: 'desc' }, { id: 'desc' }],
      newestFirst,
      query.limit + 1,
      { before: after ? new Date(after.t) : new Date() },
    );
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
  private async recommended(viewerId: string, scope: FeedScope, query: FeedQuery) {
    const cursor = query.cursor ? decodeCursor(query.cursor, recommendedCursor) : null;
    const since = new Date(Date.now() - RECOMMENDED_WINDOW_MS);
    const wanted = query.limit + 1;
    const rows: Array<{ row: PostRow; phase: 'top' | 'old' }> = [];

    if (cursor?.p !== 'old') {
      const found = await this.merged(
        scope,
        [{ createdAt: { gte: since } }, ...(cursor ? [lessLikedThan(cursor.l, cursor.i)] : [])],
        [{ likeCount: 'desc' }, { id: 'desc' }],
        mostLikedFirst,
        wanted,
        { since, atMost: cursor?.l ?? null },
      );
      rows.push(...found.map((row) => ({ row, phase: 'top' as const })));
    }
    if (rows.length < wanted) {
      const below = cursor?.p === 'old' ? [olderThan(cursor.t, cursor.i)] : [];
      const found = await this.merged(
        scope,
        [{ createdAt: { lt: since } }, ...below],
        [{ createdAt: 'desc' }, { id: 'desc' }],
        newestFirst,
        wanted - rows.length,
        { before: cursor?.p === 'old' ? new Date(cursor.t) : since },
      );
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
  mine(userId: string, query: MinePostsQuery): Promise<Page<PostResponse>> {
    const place = query.in ? { communityId: query.in === 'feed' ? null : { not: null } } : {};
    return this.written(
      userId,
      { authorId: userId, authorLeftAt: null, deletedAt: null, ...place },
      query,
    );
  }

  /** What somebody else wrote under their own name, as far as this person may read it. */
  by(viewerId: string, authorId: string, query: PageQuery): Promise<Page<PostResponse>> {
    return this.written(
      viewerId,
      { AND: [{ authorId, isAnonymous: false }, this.openTo(viewerId)] },
      query,
    );
  }

  /** One author's posts, newest first. */
  private async written(
    viewerId: string,
    which: Prisma.PostWhereInput,
    query: PageQuery,
  ): Promise<Page<PostResponse>> {
    const after = query.cursor ? decodeCursor(query.cursor, latestCursor) : null;
    const places = await this.prisma.post.findMany({
      where: { AND: after ? [which, olderThan(after.t, after.i)] : [which] },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: query.limit + 1,
      select: placeSelect,
    });
    const slice = places.slice(0, query.limit);
    const last = slice.at(-1);
    return {
      items: await this.present(viewerId, await this.load(slice)),
      nextCursor:
        places.length > query.limit && last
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
            where: { AND: [{ id: { in: ids } }, this.openTo(userId)] },
            select: postSelect,
          });
    const last = slice.at(-1);
    return {
      items: await this.present(userId, inOrder(ids, rows)),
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
    const named = rows.filter((r) => !r.isAnonymous || isBy(r, viewerId));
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
          circle: row.community && {
            id: row.community.id,
            name: row.community.name,
            coverUrl: await this.uploads.url(row.community.coverKey),
          },
          // A picture says who somebody is as much as a name does.
          imageUrls: row.authorLeftAt
            ? []
            : await Promise.all(row.images.map((image) => this.uploads.url(image.key))),
          videoUrl: row.videoKey && !row.authorLeftAt ? await this.uploads.url(row.videoKey) : null,
          likedByMe: liked.has(row.id),
          votedFor,
          now,
        }),
      ),
    );
  }
}
