import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { z } from 'zod';
import { decodeCursor, encodeCursor } from '../../common/pagination/keyset.js';
import type { Page } from '../../common/pagination/pagination.js';
import type { SearchTopic } from '../../common/search/topics.js';
import { inOrder } from '../../common/prisma/in-order.js';
import { contains } from '../../common/prisma/search.js';
import type { Prisma } from '../../generated/prisma/client.js';
import { PrismaService } from '../../infrastructure/prisma/prisma.service.js';
import type { AllowedImageType } from '../../infrastructure/storage/object-storage.js';
import { CirclesService } from '../circles/circles.service.js';
import { UserSummaryService } from '../directory/user-summary.service.js';
import { BlocksService } from '../friends/blocks.service.js';
import { ConnectionsService } from '../friends/connections.service.js';
import { NotificationsService } from '../notifications/notifications.service.js';
import { ImageUploadsService } from '../uploads/image-uploads.service.js';
import { type PlanRow, planSelect, toPlan } from './plans.mapper.js';
import {
  COVER_FOLDER,
  type CreatePlanInput,
  type PlanDetailResponse,
  type PlanListQuery,
  type PlanResponse,
  PLAN_LIFETIME_DAYS,
  type UpdatePlanInput,
} from './plans.schemas.js';

const cursorSchema = z.object({ t: z.iso.datetime(), i: z.uuid() });
type PageQuery = Pick<PlanListQuery, 'cursor' | 'limit'>;

/** How many friends hear about one new friends-only plan. */
const MAX_NOTIFIED_FRIENDS = 500;
const MAX_LISTED_PARTICIPANTS = 50;

/** What a search shortcut finds besides titles that contain its word. */
const TOPIC_PLANS: Record<SearchTopic, Prisma.PlanWhereInput[]> = {
  coffee: [{ activityKey: 'coffee' }],
  boardGames: [{ activityKey: 'games' }],
  art: [{ skill: { category: 'creative' } }],
  sports: [
    { activityKey: { in: ['sports', 'badminton', 'padel', 'cricket', 'football', 'gym'] } },
    { skill: { category: 'sport' } },
  ],
};

const notFound = () =>
  new NotFoundException({ code: 'plan_not_found', message: 'This plan is no longer here.' });

@Injectable()
export class PlansService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly summaries: UserSummaryService,
    private readonly blocks: BlocksService,
    private readonly connections: ConnectionsService,
    private readonly circles: CirclesService,
    private readonly notifications: NotificationsService,
    private readonly uploads: ImageUploadsService,
  ) {}

  coverTicket(userId: string, contentType: AllowedImageType, sizeBytes: number) {
    return this.uploads.createTicket(userId, COVER_FOLDER, contentType, sizeBytes);
  }

  // ── Create and cancel ───────────────────────────────────────────────────────────

  async create(userId: string, input: CreatePlanInput): Promise<PlanDetailResponse> {
    const me = await this.prisma.user.findUniqueOrThrow({
      where: { id: userId },
      select: { cityId: true, displayName: true },
    });
    if (!me.cityId)
      throw new ConflictException({
        code: 'city_required',
        message: 'Choose your city on your profile first.',
      });

    if (input.circleId && !(await this.circles.postAccess(userId, input.circleId)).canPost)
      throw new ForbiddenException({
        code: 'not_a_member',
        message: 'Join this circle to make a plan in it.',
      });
    if (input.kind === 'SKILL_EXCHANGE') {
      const skill = await this.prisma.skill.findUnique({
        where: { id: input.skillId },
        select: { id: true },
      });
      if (!skill)
        throw new BadRequestException({
          code: 'unknown_skill',
          message: 'Choose a skill from the list.',
        });
    }

    const wanted = [...new Set(input.taggedFriendIds)];
    const tagged = await this.connections.friendsAmong(userId, wanted);
    if (tagged.length !== wanted.length)
      throw new BadRequestException({
        code: 'can_only_tag_friends',
        message: 'You can only tag people you are connected with.',
      });

    const coverKey = input.coverKey
      ? await this.uploads.verify(userId, COVER_FOLDER, input.coverKey)
      : null;
    // A plan inside a circle is for that circle; "friends only" is about plans in the city.
    const friendsOnly = input.friendsOnly && !input.circleId;

    const { id } = await this.prisma.plan.create({
      data: {
        authorId: userId,
        cityId: me.cityId,
        communityId: input.circleId ?? null,
        kind: input.kind,
        activityKey: input.kind === 'REGULAR' ? input.activity : 'skill',
        activityCustom:
          input.kind === 'REGULAR' && input.activity === 'custom' ? input.activityCustom : null,
        skillId: input.kind === 'SKILL_EXCHANGE' ? input.skillId : null,
        skillMode: input.kind === 'SKILL_EXCHANGE' ? input.skillMode : null,
        title: input.title,
        coverKey,
        friendsCount: input.friendsCount,
        friendsOnly,
        firstTimersWelcome: input.firstTimersWelcome,
        plannedFor: input.day ? new Date(input.day) : null,
        areaText: input.area ?? null,
        expiresAt: new Date(Date.now() + PLAN_LIFETIME_DAYS * 86_400_000),
        taggedFriends: { create: tagged.map((friendId) => ({ userId: friendId })) },
      },
      select: { id: true },
    });

    await this.announce(id, userId, me.displayName, input.title, tagged, friendsOnly);
    return this.detail(userId, id);
  }

  /** Another picture, or no more answers. */
  async update(
    userId: string,
    planId: string,
    { coverKey, isOpen }: UpdatePlanInput,
  ): Promise<PlanDetailResponse> {
    const cover = coverKey ? await this.uploads.verify(userId, COVER_FOLDER, coverKey) : undefined;
    const changed = await this.prisma.plan.updateMany({
      where: { id: planId, authorId: userId, status: 'ACTIVE', expiresAt: { gt: new Date() } },
      data: {
        coverKey: cover,
        closedAt: isOpen === undefined ? undefined : isOpen ? null : new Date(),
      },
    });
    if (changed.count === 0) throw notFound();
    return this.detail(userId, planId);
  }

  async cancel(userId: string, planId: string): Promise<void> {
    const done = await this.prisma.plan.updateMany({
      where: { id: planId, authorId: userId, status: 'ACTIVE' },
      data: { status: 'CANCELLED' },
    });
    if (done.count === 0) throw notFound();
  }

  // ── Reading ─────────────────────────────────────────────────────────────────────

  async list(viewerId: string, query: PlanListQuery): Promise<Page<PlanResponse>> {
    const scope: Prisma.PlanWhereInput[] = [
      { status: 'ACTIVE', expiresAt: { gt: new Date() } },
      { author: { status: 'ACTIVE', ...this.blocks.visibleTo(viewerId) } },
    ];
    if (query.circleId) {
      if (!(await this.circles.postAccess(viewerId, query.circleId)).canRead)
        throw new ForbiddenException({
          code: 'members_only',
          message: 'Only members of this circle can see this.',
        });
      scope.push({ communityId: query.circleId });
    } else {
      const city = await this.inMyCity(viewerId);
      if (!city) return { items: [], nextCursor: null };
      scope.push(...city);
    }
    if (query.q || query.topic)
      scope.push({
        OR: [
          ...(query.q ? [{ title: contains(query.q) }, { areaText: contains(query.q) }] : []),
          ...(query.topic ? TOPIC_PLANS[query.topic] : []),
        ],
      });
    return this.newestFirst(viewerId, scope, query);
  }

  /**
   * City plans still waiting for my answer: not mine, not asked, not swiped past. Answered plans
   * drop out of the scope, so the cursor (a time) stays right while cards are swiped away.
   */
  async deck(
    viewerId: string,
    query: PageQuery,
  ): Promise<Page<PlanResponse> & { hasSkipped: boolean }> {
    const city = await this.inMyCity(viewerId);
    if (!city) return { items: [], nextCursor: null, hasSkipped: false };
    const open = { status: 'ACTIVE' as const, closedAt: null, expiresAt: { gt: new Date() } };
    const skipped = this.prisma.planSkip.findFirst({
      where: { userId: viewerId, plan: open },
      select: { planId: true },
    });
    const page = this.newestFirst(
      viewerId,
      [
        open,
        { author: { status: 'ACTIVE', ...this.blocks.visibleTo(viewerId) } },
        ...city,
        { authorId: { not: viewerId } },
        { participants: { none: { userId: viewerId } } },
        { skips: { none: { userId: viewerId } } },
      ],
      query,
    );
    const [cards, one] = await Promise.all([page, skipped]);
    return { ...cards, hasSkipped: one !== null };
  }

  /** Plans I made and did not cancel, newest first, over or not. */
  mine(userId: string, query: PageQuery): Promise<Page<PlanResponse>> {
    return this.newestFirst(userId, [{ authorId: userId, status: { not: 'CANCELLED' } }], query);
  }

  /** What somebody else planned, as far as this person may see it. Who joined what stays private. */
  by(viewerId: string, authorId: string, query: PageQuery): Promise<Page<PlanResponse>> {
    return this.newestFirst(
      viewerId,
      [{ authorId, status: { not: 'CANCELLED' } }, this.openTo(viewerId)],
      query,
    );
  }

  /** Plans I asked to join or am in, most recent request first. */
  async joined(userId: string, query: PageQuery): Promise<Page<PlanResponse>> {
    const after = query.cursor ? decodeCursor(query.cursor, cursorSchema) : null;
    const rows = await this.prisma.planParticipant.findMany({
      where: {
        userId,
        status: { in: ['REQUESTED', 'JOINED'] },
        ...(after
          ? {
              OR: [
                { createdAt: { lt: new Date(after.t) } },
                { createdAt: new Date(after.t), planId: { lt: after.i } },
              ],
            }
          : {}),
      },
      orderBy: [{ createdAt: 'desc' }, { planId: 'desc' }],
      take: query.limit + 1,
      select: { planId: true, createdAt: true },
    });
    const slice = rows.slice(0, query.limit);
    const last = slice.at(-1);
    return {
      items: await this.visibleByIds(
        userId,
        slice.map((r) => r.planId),
      ),
      nextCursor:
        rows.length > query.limit && last
          ? encodeCursor({ t: last.createdAt.toISOString(), i: last.planId })
          : null,
    };
  }

  /** The plans among `ids` that this person may see now, in the order given. */
  async visibleByIds(viewerId: string, ids: string[]): Promise<PlanResponse[]> {
    if (ids.length === 0) return [];
    const rows = await this.prisma.plan.findMany({
      where: { AND: [{ id: { in: ids } }, this.openTo(viewerId)] },
      select: planSelect(viewerId),
    });
    return this.present(viewerId, inOrder(ids, rows));
  }

  async detail(viewerId: string, planId: string): Promise<PlanDetailResponse> {
    await this.assertVisible(viewerId, planId);
    const row = await this.prisma.plan.findUniqueOrThrow({
      where: { id: planId },
      select: planSelect(viewerId),
    });
    const [plan] = await this.present(viewerId, [row]);
    if (!plan) throw notFound();

    const seesList = plan.myStatus === 'author' || plan.myStatus === 'joined';
    const [tagged, joined, pendingRequests] = await Promise.all([
      this.prisma.planTaggedFriend.findMany({
        where: { planId, status: 'JOINED' },
        select: { userId: true },
      }),
      seesList
        ? this.prisma.planParticipant.findMany({
            where: { planId, status: 'JOINED' },
            orderBy: { createdAt: 'asc' },
            take: MAX_LISTED_PARTICIPANTS,
            select: { userId: true },
          })
        : Promise.resolve([]),
      plan.myStatus === 'author'
        ? this.prisma.planParticipant.count({ where: { planId, status: 'REQUESTED' } })
        : Promise.resolve(0),
    ]);
    const people = await this.summaries.summaries([
      ...new Set([...tagged, ...joined].map((r) => r.userId)),
    ]);
    const cards = (rows: { userId: string }[]) =>
      rows.flatMap((r) => {
        const person = people.get(r.userId);
        return person ? [person] : [];
      });
    // Each person is named once: a tagged friend under "coming with them", not in the list too.
    const withThem = new Set(tagged.map((r) => r.userId));
    return {
      ...plan,
      withFriends: cards(tagged),
      participants: cards(joined.filter((r) => !withThem.has(r.userId))),
      pendingRequests,
    };
  }

  /** Every plan this person may open now, as a filter: the same rule as `assertVisible`. */
  openTo(viewerId: string): Prisma.PlanWhereInput {
    return {
      OR: [
        { authorId: viewerId },
        {
          status: { not: 'CANCELLED' },
          author: { status: 'ACTIVE', ...this.blocks.visibleTo(viewerId) },
          OR: [
            { communityId: null, ...this.audience(viewerId) },
            { community: this.circles.readableBy(viewerId) },
          ],
        },
      ],
    };
  }

  /**
   * The one visibility check for a single plan, shared by joining, answering and reporting.
   * A plan the viewer may not see answers exactly like a plan that does not exist.
   */
  async assertVisible(viewerId: string, planId: string) {
    const plan = await this.prisma.plan.findFirst({
      where: { id: planId, author: { status: 'ACTIVE' } },
      select: {
        id: true,
        authorId: true,
        communityId: true,
        title: true,
        status: true,
        expiresAt: true,
        closedAt: true,
        friendsOnly: true,
        taggedFriends: { where: { userId: viewerId }, select: { userId: true } },
      },
    });
    if (!plan) throw notFound();
    if (plan.authorId === viewerId) return plan;
    if (plan.status === 'CANCELLED') throw notFound();
    if (await this.blocks.isBlockedEitherWay(viewerId, plan.authorId)) throw notFound();
    if (plan.communityId) {
      if (!(await this.circles.postAccess(viewerId, plan.communityId)).canRead) throw notFound();
      return plan;
    }
    if (plan.friendsOnly && plan.taggedFriends.length === 0) {
      const friends = await this.connections.friendsAmong(viewerId, [plan.authorId]);
      if (friends.length === 0) throw notFound();
    }
    return plan;
  }

  // ── Internals ───────────────────────────────────────────────────────────────────

  /** The plans of my city that are meant for me, or null before a city is chosen. */
  private async inMyCity(viewerId: string): Promise<Prisma.PlanWhereInput[] | null> {
    const { cityId } = await this.prisma.user.findUniqueOrThrow({
      where: { id: viewerId },
      select: { cityId: true },
    });
    return cityId ? [{ communityId: null, cityId }, this.audience(viewerId)] : null;
  }

  private async newestFirst(
    viewerId: string,
    scope: Prisma.PlanWhereInput[],
    query: PageQuery,
  ): Promise<Page<PlanResponse>> {
    const after = query.cursor ? decodeCursor(query.cursor, cursorSchema) : null;
    const places = await this.prisma.plan.findMany({
      where: {
        AND: after
          ? [
              ...scope,
              {
                createdAt: { lte: new Date(after.t) },
                OR: [
                  { createdAt: { lt: new Date(after.t) } },
                  { createdAt: new Date(after.t), id: { lt: after.i } },
                ],
              },
            ]
          : scope,
      },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: query.limit + 1,
      select: { id: true, createdAt: true },
    });
    const slice = places.slice(0, query.limit);
    const last = slice.at(-1);
    const ids = slice.map((place) => place.id);
    const rows =
      ids.length === 0
        ? []
        : await this.prisma.plan.findMany({
            where: { id: { in: ids } },
            select: planSelect(viewerId),
          });
    return {
      items: await this.present(viewerId, inOrder(ids, rows)),
      nextCursor:
        places.length > query.limit && last
          ? encodeCursor({ t: last.createdAt.toISOString(), i: last.id })
          : null,
    };
  }

  /** Who a city plan is for: everyone, or (friends only) its author, their connections and the tagged. */
  private audience(viewerId: string): Prisma.PlanWhereInput {
    return {
      OR: [
        { friendsOnly: false },
        { authorId: viewerId },
        { author: this.connections.friendOf(viewerId) },
        { taggedFriends: { some: { userId: viewerId } } },
      ],
    };
  }

  private async present(viewerId: string, rows: PlanRow[]): Promise<PlanResponse[]> {
    if (rows.length === 0) return [];
    const [people, grouped] = await Promise.all([
      this.summaries.summaries([...new Set(rows.map((r) => r.authorId))]),
      this.prisma.planParticipant.groupBy({
        by: ['planId', 'status'],
        where: { planId: { in: rows.map((r) => r.id) }, status: { in: ['REQUESTED', 'JOINED'] } },
        _count: { _all: true },
      }),
    ]);
    const countOf = (planId: string, status: 'REQUESTED' | 'JOINED') =>
      grouped.find((g) => g.planId === planId && g.status === status)?._count._all ?? 0;
    const now = Date.now();
    const plans = await Promise.all(
      rows.map(async (row) => {
        const author = people.get(row.authorId);
        if (!author) return null;
        const coverUrl = row.coverKey ? await this.uploads.url(row.coverKey) : null;
        const counts = {
          joined: countOf(row.id, 'JOINED'),
          requested: countOf(row.id, 'REQUESTED'),
        };
        return toPlan(row, { viewerId, author, coverUrl, now, counts });
      }),
    );
    return plans.filter((plan) => plan !== null);
  }

  private async announce(
    planId: string,
    authorId: string,
    person: string,
    title: string,
    tagged: string[],
    friendsOnly: boolean,
  ): Promise<void> {
    const data = { route: `/plans/${planId}`, person, name: title };
    await this.notifications.notifyManySafely(tagged, { type: 'plan_tagged', data });
    if (!friendsOnly) return;
    const friends = await this.connections.friendIds(authorId, MAX_NOTIFIED_FRIENDS);
    const alreadyTold = new Set(tagged);
    await this.notifications.notifyManySafely(
      friends.filter((id) => !alreadyTold.has(id)),
      { type: 'friend_plan', data },
    );
  }
}
