import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { z } from 'zod';
import { isUniqueViolation } from '../../common/prisma/errors.js';
import { decodeCursor, encodeCursor } from '../../common/pagination/keyset.js';
import type { Page } from '../../common/pagination/pagination.js';
import type { SearchTopic } from '../../common/search/topics.js';
import { inOrder } from '../../common/prisma/in-order.js';
import { contains } from '../../common/prisma/search.js';
import type { Prisma } from '../../generated/prisma/client.js';
import { PrismaService } from '../../infrastructure/prisma/prisma.service.js';
import type { AllowedImageType } from '../../infrastructure/storage/object-storage.js';
import { UserSummaryService } from '../directory/user-summary.service.js';
import { BlocksService } from '../friends/blocks.service.js';
import { ImageUploadsService } from '../uploads/image-uploads.service.js';
import {
  type CircleCard,
  type CircleDetail,
  type CircleListQuery,
  type CreateCircleInput,
  type LedCircle,
  COVER_FOLDER,
  MAX_PENDING_CIRCLES,
  type MyStatus,
} from './circles.schemas.js';

/** Far more circles than anybody is in; it only stops one odd account from slowing its own feed. */
const MAX_JOINED = 500;
/** So many circles of one person fit on their profile. */
const MAX_LED = 10;

/** What a list needs of a circle: one query, with the city. */
const cardSelect = {
  id: true,
  name: true,
  category: true,
  coverKey: true,
  memberCount: true,
  requiresApproval: true,
  status: true,
  cityId: true,
  isLounge: true,
  city: { select: { id: true, name: true, nameAr: true } },
} satisfies Prisma.CommunitySelect;
type CardRow = Prisma.CommunityGetPayload<{ select: typeof cardSelect }>;

/** "Biggest first", with the id breaking ties: the order the discover indexes are built for. */
const BY_SIZE: Prisma.CommunityOrderByWithRelationInput[] = [
  { memberCount: 'desc' },
  { id: 'desc' },
];

/** The category a search shortcut stands for, besides names that contain its word. */
const TOPIC_CATEGORY = {
  coffee: 'FOOD_COOKING',
  boardGames: 'GAMING',
  art: 'ARTS_CULTURE',
  sports: 'SPORTS_FITNESS',
} as const satisfies Record<SearchTopic, string>;

const cursorSchema = z.object({ p: z.enum(['c', 'o']), m: z.number().int().min(0), i: z.uuid() });
type Cursor = z.infer<typeof cursorSchema>;

export const roleToStatus = (role: 'MEMBER' | 'ADMIN' | 'OWNER'): MyStatus =>
  role === 'OWNER' ? 'owner' : role === 'ADMIN' ? 'admin' : 'member';

@Injectable()
export class CirclesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly uploads: ImageUploadsService,
    private readonly summaries: UserSummaryService,
    private readonly blocks: BlocksService,
  ) {}

  // ── Browse ──────────────────────────────────────────────────────────────────────

  /**
   * "Suggested for you": approved circles, your city's first and biggest first, then the other cities'.
   * Keyset paging with an opaque cursor, so page 1 and page 500 cost the same. Circles you are already
   * in (or were removed from) are left out unless `includeJoined` is set, which search uses.
   */
  async discover(viewerId: string, query: CircleListQuery): Promise<Page<CircleCard>> {
    const viewer = await this.prisma.user.findUniqueOrThrow({
      where: { id: viewerId },
      select: { cityId: true },
    });
    const explicitCity = query.cityId ?? null;
    const homeCity = explicitCity ?? viewer.cityId;

    const base: Prisma.CommunityWhereInput = {
      status: 'APPROVED',
      ...(query.category ? { category: query.category } : {}),
      // Under AND: the paging below adds its own OR.
      ...(query.q || query.topic
        ? {
            AND: [
              {
                OR: [
                  ...(query.q ? [{ name: contains(query.q) }] : []),
                  ...(query.topic ? [{ category: TOPIC_CATEGORY[query.topic] }] : []),
                ],
              },
            ],
          }
        : {}),
      ...(query.includeJoined
        ? {}
        : {
            members: {
              none: { userId: viewerId, status: { in: ['ACTIVE', 'REQUESTED', 'BANNED'] } },
            },
          }),
    };

    const fetchPhase = (phase: 'c' | 'o', after: Cursor | undefined, take: number) =>
      this.prisma.community.findMany({
        where: {
          ...base,
          ...(homeCity ? { cityId: phase === 'c' ? homeCity : { not: homeCity } } : {}),
          // Another city's Lounge is not something to join.
          ...(phase === 'c' && homeCity === viewer.cityId ? {} : { isLounge: false }),
          ...(after
            ? {
                OR: [
                  { memberCount: { lt: after.m } },
                  { memberCount: after.m, id: { lt: after.i } },
                ],
              }
            : {}),
        },
        orderBy: BY_SIZE,
        take,
        select: cardSelect,
      });

    const cursor = query.cursor ? decodeCursor(query.cursor, cursorSchema) : undefined;
    const rows: Array<{ row: CardRow; phase: 'c' | 'o' }> = [];
    // Without a home city there is nothing to put first: one phase over everything.
    let phase: 'c' | 'o' | null = !homeCity ? 'o' : (cursor?.p ?? 'c');
    let after = cursor;
    const wanted = query.limit + 1;
    while (phase && rows.length < wanted) {
      const need = wanted - rows.length;
      const found = await fetchPhase(phase, after, need);
      rows.push(...found.map((row) => ({ row, phase: phase! })));
      if (found.length < need) {
        // This phase is used up: your city's circles are followed by the rest (never when one city was asked for).
        phase = phase === 'c' && homeCity && !explicitCity ? 'o' : null;
        after = undefined;
      }
    }

    const hasMore = rows.length > query.limit;
    const slice = hasMore ? rows.slice(0, query.limit) : rows;
    const last = slice.at(-1);
    return {
      items: await this.toCards(
        viewerId,
        slice.map((s) => s.row),
      ),
      nextCursor:
        hasMore && last
          ? encodeCursor({ p: last.phase, m: last.row.memberCount, i: last.row.id })
          : null,
    };
  }

  /** Circles the person belongs to, asked to join, or created (including ones still being reviewed). */
  async mine(
    viewerId: string,
    cursor: string | undefined,
    limit: number,
  ): Promise<Page<CircleCard>> {
    const rows = await this.prisma.community.findMany({
      where: {
        OR: [
          { members: { some: { userId: viewerId, status: { in: ['ACTIVE', 'REQUESTED'] } } } },
          { createdById: viewerId, status: { in: ['PENDING', 'REJECTED'] } },
        ],
        status: { not: 'ARCHIVED' },
      },
      orderBy: [{ id: 'desc' }],
      take: limit + 1,
      ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
      select: cardSelect,
    });
    const hasMore = rows.length > limit;
    const slice = hasMore ? rows.slice(0, limit) : rows;
    return {
      items: await this.toCards(viewerId, slice),
      nextCursor: hasMore ? (slice.at(-1)?.id ?? null) : null,
    };
  }

  async detail(viewerId: string, circleId: string): Promise<CircleDetail> {
    const circle = await this.prisma.community.findUnique({
      where: { id: circleId },
      select: {
        ...cardSelect,
        description: true,
        createdAt: true,
        showCreator: true,
        createdById: true,
        reviewNote: true,
        skill: { select: { id: true, nameEn: true } },
      },
    });
    // A circle that is not approved is the creator's business only: everyone else gets "not found".
    if (!circle || (circle.status !== 'APPROVED' && circle.createdById !== viewerId))
      throw new NotFoundException({
        code: 'circle_not_found',
        message: 'This circle was not found.',
      });

    const myStatus = (await this.myStatuses(viewerId, [circleId])).get(circleId) ?? 'none';
    const isAdmin = myStatus === 'owner' || myStatus === 'admin';
    const [pendingRequests, runBy, cover] = await Promise.all([
      isAdmin
        ? this.prisma.communityMember.count({
            where: { communityId: circleId, status: 'REQUESTED' },
          })
        : Promise.resolve(0),
      circle.showCreator && circle.createdById
        ? this.runBy(viewerId, circle.createdById)
        : Promise.resolve(null),
      this.uploads.url(circle.coverKey),
    ]);

    return {
      id: circle.id,
      name: circle.name,
      category: circle.category,
      coverUrl: cover,
      memberCount: circle.memberCount,
      city: circle.city,
      requiresApproval: circle.requiresApproval,
      status: circle.status,
      myStatus,
      isLounge: circle.isLounge,
      description: circle.description,
      skill: circle.skill ? { id: circle.skill.id, name: circle.skill.nameEn } : null,
      createdAt: circle.createdAt.toISOString(),
      runBy,
      reviewNote: circle.createdById === viewerId ? circle.reviewNote : null,
      pendingRequests,
      canInvite: myStatus === 'member' || isAdmin,
    };
  }

  /** The "Run by" card. Blocking hides it, in both directions. */
  private async runBy(viewerId: string, creatorId: string) {
    if (viewerId !== creatorId && (await this.blocks.isBlockedEitherWay(viewerId, creatorId)))
      return null;
    return (await this.summaries.summaries([creatorId])).get(creatorId) ?? null;
  }

  // ── Create ──────────────────────────────────────────────────────────────────────

  coverTicket(userId: string, contentType: AllowedImageType, sizeBytes: number) {
    return this.uploads.createTicket(userId, COVER_FOLDER, contentType, sizeBytes);
  }

  /**
   * Creates a circle that waits for an admin. The creator is its owner and first member straight away,
   * but nobody else can see it until it is approved. All of it commits together or not at all.
   */
  async assertSkill(skillId: string): Promise<void> {
    if ((await this.prisma.skill.count({ where: { id: skillId } })) === 0)
      throw new BadRequestException({
        code: 'unknown_skill',
        message: 'Choose a skill from the list.',
      });
  }

  async create(userId: string, input: CreateCircleInput): Promise<CircleDetail> {
    const user = await this.prisma.user.findUniqueOrThrow({
      where: { id: userId },
      select: { cityId: true },
    });
    if (!user.cityId)
      throw new ConflictException({
        code: 'city_required',
        message: 'Choose your city on your profile first.',
      });

    if (input.skillId) await this.assertSkill(input.skillId);

    // Checked last: it reads storage, and everything above is cheap.
    const coverKey = await this.uploads.verify(userId, COVER_FOLDER, input.coverKey);

    try {
      const circle = await this.prisma.$transaction(async (tx) => {
        // The person's row is locked first, so several submissions sent at once are counted one by one.
        await tx.$queryRaw`SELECT 1 FROM "users" WHERE "id" = ${userId}::uuid FOR UPDATE`;
        const pending = await tx.community.count({
          where: { createdById: userId, status: 'PENDING' },
        });
        if (pending >= MAX_PENDING_CIRCLES)
          throw new ConflictException({
            code: 'too_many_pending',
            message: 'You already have circles waiting for review. Please wait for them first.',
          });

        const taken = await tx.community.findFirst({
          where: {
            cityId: user.cityId!,
            name: { equals: input.name, mode: 'insensitive' },
            status: { in: ['PENDING', 'APPROVED'] },
          },
          select: { id: true },
        });
        if (taken)
          throw new ConflictException({
            code: 'circle_name_taken',
            message: 'A circle with this name already exists in your city.',
          });
        return tx.community.create({
          data: {
            name: input.name,
            description: input.description,
            category: input.category,
            skillId: input.skillId,
            coverKey,
            showCreator: input.showCreator,
            cityId: user.cityId!,
            createdById: userId,
            memberCount: 1,
            members: { create: { userId, role: 'OWNER', status: 'ACTIVE' } },
          },
          select: { id: true },
        });
      });
      return this.detail(userId, circle.id);
    } catch (error) {
      if (isUniqueViolation(error))
        throw new ConflictException({
          code: 'circle_name_taken',
          message: 'A circle with this name already exists in your city.',
        });
      throw error;
    }
  }

  // ── For other features ──────────────────────────────────────────────────────────

  /** A filter for queries over things inside a circle: circles whose contents this person may read. */
  readableBy(viewerId: string): Prisma.CommunityWhereInput {
    return {
      status: 'APPROVED',
      members: { none: { userId: viewerId, status: 'BANNED' } },
      OR: [
        { requiresApproval: false },
        { members: { some: { userId: viewerId, status: 'ACTIVE' } } },
      ],
    };
  }

  /** The circles I am in now. People join a handful, so all of them fit in one filter. */
  async joinedIds(userId: string): Promise<string[]> {
    const rows = await this.prisma.communityMember.findMany({
      where: { userId, status: 'ACTIVE', community: { status: 'APPROVED' } },
      select: { communityId: true },
      take: MAX_JOINED,
    });
    return rows.map((r) => r.communityId);
  }

  /** Cards of the live circles among `ids`, in the order given. */
  async cardsByIds(viewerId: string, ids: string[]): Promise<CircleCard[]> {
    if (ids.length === 0) return [];
    const rows = await this.prisma.community.findMany({
      where: { id: { in: ids }, status: 'APPROVED' },
      select: cardSelect,
    });
    return this.toCards(viewerId, inOrder(ids, rows));
  }

  /**
   * What a person may do with a circle's posts. Members read and write; an open circle can also be
   * read before joining; a "request to join" circle keeps its posts for its members.
   */
  async postAccess(
    viewerId: string,
    circleId: string,
  ): Promise<{ canRead: boolean; canPost: boolean }> {
    const circle = await this.prisma.community.findFirst({
      where: { id: circleId, status: 'APPROVED' },
      select: {
        requiresApproval: true,
        members: {
          where: { userId: viewerId, status: { in: ['ACTIVE', 'BANNED'] } },
          select: { status: true },
        },
      },
    });
    if (!circle)
      throw new NotFoundException({
        code: 'circle_not_found',
        message: 'This circle was not found.',
      });
    const status = circle.members[0]?.status;
    if (status === 'BANNED') return { canRead: false, canPost: false };
    const member = status === 'ACTIVE';
    return { canRead: member || !circle.requiresApproval, canPost: member };
  }

  /**
   * Do they run, or help run, a live circle? Somebody who chose not to be named as the one who
   * runs a circle is not named here either, except to themselves.
   */
  async adminOf(viewerId: string, userId: string): Promise<string | null> {
    const role = await this.prisma.communityMember.findFirst({
      where: {
        userId,
        status: 'ACTIVE',
        community: { status: 'APPROVED' },
        OR: [
          { role: 'ADMIN' },
          { role: 'OWNER', ...(viewerId === userId ? {} : { community: { showCreator: true } }) },
        ],
      },
      // The one they have run the longest, so that the name on their profile does not jump around.
      orderBy: { joinedAt: 'asc' },
      select: { community: { select: { name: true } } },
    });
    return role?.community.name ?? null;
  }

  /** The circles somebody runs, for their profile. Only they see those that wait or hide their name. */
  async ledBy(viewerId: string, userId: string): Promise<LedCircle[]> {
    // From their memberships, of which there are few, and not through every circle by size.
    const rows = await this.prisma.communityMember.findMany({
      where: {
        userId,
        role: 'OWNER',
        status: 'ACTIVE',
        community:
          viewerId === userId
            ? { status: { in: ['APPROVED', 'PENDING'] } }
            : { status: 'APPROVED', showCreator: true },
      },
      orderBy: [{ community: { memberCount: 'desc' } }, { communityId: 'desc' }],
      take: MAX_LED,
      select: {
        community: { select: { id: true, name: true, coverKey: true, memberCount: true } },
      },
    });
    return Promise.all(
      rows.map(async ({ community: { coverKey, ...circle } }) => ({
        ...circle,
        coverUrl: await this.uploads.url(coverKey),
      })),
    );
  }

  // ── Shared with the other circle services ───────────────────────────────────────

  /** One query for the whole page: how the viewer relates to each circle. */
  async myStatuses(viewerId: string, circleIds: string[]): Promise<Map<string, MyStatus>> {
    const map = new Map<string, MyStatus>();
    if (circleIds.length > 0) {
      const rows = await this.prisma.communityMember.findMany({
        where: {
          userId: viewerId,
          communityId: { in: circleIds },
          status: { in: ['ACTIVE', 'REQUESTED'] },
        },
        select: { communityId: true, role: true, status: true },
      });
      for (const r of rows)
        map.set(r.communityId, r.status === 'REQUESTED' ? 'requested' : roleToStatus(r.role));
    }
    return map;
  }

  private async toCards(viewerId: string, rows: CardRow[]): Promise<CircleCard[]> {
    const statuses = await this.myStatuses(
      viewerId,
      rows.map((r) => r.id),
    );
    return Promise.all(
      rows.map(async (r) => ({
        id: r.id,
        name: r.name,
        category: r.category,
        coverUrl: await this.uploads.url(r.coverKey),
        memberCount: r.memberCount,
        city: r.city,
        requiresApproval: r.requiresApproval,
        status: r.status,
        myStatus: statuses.get(r.id) ?? 'none',
        isLounge: r.isLounge,
      })),
    );
  }
}
