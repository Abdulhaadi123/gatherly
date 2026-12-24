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
import { CacheService } from '../../infrastructure/cache/cache.service.js';
import { PrismaService } from '../../infrastructure/prisma/prisma.service.js';
import type { AllowedImageType } from '../../infrastructure/storage/object-storage.js';
import { CirclesService } from '../circles/circles.service.js';
import { UserSummaryService } from '../directory/user-summary.service.js';
import { BlocksService } from '../friends/blocks.service.js';
import { ConnectionsService } from '../friends/connections.service.js';
import { ReportsService } from '../friends/reports.service.js';
import { NotificationsService } from '../notifications/notifications.service.js';
import { ImageUploadsService } from '../uploads/image-uploads.service.js';
import { openRefunds } from './cancel-event.js';
import {
  type EventRow,
  eventSelect,
  registrationStatus,
  statusAt,
  toCard,
} from './events.mapper.js';
import {
  COVER_FOLDER,
  type CreateEventInput,
  type EventCard,
  type EventDetail,
  type EventListQuery,
  type EventPageQuery,
  MAX_EVENT_DAYS,
  type UpdateEventInput,
} from './events.schemas.js';

const cursorSchema = z.object({ t: z.iso.datetime(), i: z.uuid() });

/** Seats that are asked for or held: what "going" and the ticket screen count as mine. */
export const LIVE_REGISTRATIONS = [
  'REQUESTED',
  'APPROVED',
  'PAYMENT_PENDING',
  'CONFIRMED',
  'ATTENDED',
] as const;

const TOPIC_EVENTS: Record<SearchTopic, Prisma.EventWhereInput[]> = {
  coffee: [{ category: 'FOOD_DRINK' }],
  boardGames: [{ category: 'GAMES' }],
  art: [{ category: 'ARTS_CRAFTS' }],
  sports: [{ category: 'SPORTS' }],
};

const notFound = () =>
  new NotFoundException({ code: 'event_not_found', message: 'This event is no longer here.' });

const capacityBelowSeats = () =>
  new ConflictException({
    code: 'capacity_below_seats',
    message: 'More people than that already have a seat.',
  });

const AREA_LIMIT = 12;
const AREAS_KEPT_S = 60;

/**
 * Still to come or going on. The start is named too, because lists are read in that order: without it
 * the database walks past every event there ever was to find the first one that is not over.
 */
const notOver = (now = new Date()): Prisma.EventWhereInput => ({
  startsAt: { gt: new Date(now.getTime() - MAX_EVENT_DAYS * 86_400_000) },
  endsAt: { gt: now },
});
/** As much of a review as fits under a card. */
const QUOTE_LENGTH = 140;

/** A search word can name the event, its area, the person hosting it or its circle. */
const matching = (q: string): Prisma.EventWhereInput[] => {
  const like = contains(q);
  return [
    { title: like },
    { areaText: like },
    { host: { displayName: like } },
    { community: { name: like } },
  ];
};

@Injectable()
export class EventsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly cache: CacheService,
    private readonly summaries: UserSummaryService,
    private readonly blocks: BlocksService,
    private readonly connections: ConnectionsService,
    private readonly circles: CirclesService,
    private readonly reports: ReportsService,
    private readonly notifications: NotificationsService,
    private readonly uploads: ImageUploadsService,
  ) {}

  coverTicket(userId: string, contentType: AllowedImageType, sizeBytes: number) {
    return this.uploads.createTicket(userId, COVER_FOLDER, contentType, sizeBytes);
  }

  /** Has this person held at least one event that was not called off? */
  async hasHosted(userId: string): Promise<boolean> {
    const held = await this.prisma.event.findFirst({
      where: { hostId: userId, status: { not: 'CANCELLED' }, endsAt: { lt: new Date() } },
      select: { id: true },
    });
    return held !== null;
  }

  // ── Create, change, cancel ──────────────────────────────────────────────────────

  async create(userId: string, input: CreateEventInput): Promise<EventDetail> {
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
        message: 'Join this circle to host an event in it.',
      });
    if (input.skillId) {
      const skill = await this.prisma.skill.count({ where: { id: input.skillId } });
      if (skill === 0)
        throw new BadRequestException({
          code: 'unknown_skill',
          message: 'Choose a skill from the list.',
        });
    }
    const isPaid = input.ticketTypes.length > 0;
    if (isPaid && (await this.prisma.hostPayoutAccount.count({ where: { userId } })) === 0)
      throw new ConflictException({
        code: 'payout_account_required',
        message: 'Add where we should send your earnings before selling tickets.',
      });

    const wanted = [...new Set(input.coHostIds)];
    const coHosts = await this.connections.friendsAmong(userId, wanted);
    if (coHosts.length !== wanted.length)
      throw new BadRequestException({
        code: 'can_only_invite_friends',
        message: 'You can only ask people you are connected with to co-host.',
      });
    const coverKey = await this.coverFor(userId, input.coverKey, input.duplicatedFromId);

    const { id } = await this.prisma.event.create({
      data: {
        hostId: userId,
        cityId: me.cityId,
        communityId: input.circleId ?? null,
        title: input.title,
        description: input.description,
        coverKey,
        category: input.category,
        skillId: input.skillId ?? null,
        startsAt: new Date(input.startsAt),
        endsAt: new Date(input.endsAt),
        areaText: input.area,
        venueText: input.venue,
        audience: input.audience,
        registrationClosesHoursBefore: input.registrationClosesHoursBefore,
        capacity: input.capacity ?? null,
        requiresApproval: input.requiresApproval,
        isPaid,
        conductAcceptedAt: new Date(),
        duplicatedFromId: input.duplicatedFromId ?? null,
        ticketTypes: {
          create: input.ticketTypes.map((type, position) => ({
            name: type.name,
            priceMinor: type.priceMinor,
            quantity: type.quantity ?? null,
            position,
          })),
        },
        coHosts: { create: coHosts.map((friendId) => ({ userId: friendId })) },
      },
      select: { id: true },
    });

    await this.notifications.notifyManySafely(coHosts, {
      type: 'event_cohost_invite',
      data: { route: `/events/${id}`, person: me.displayName, name: input.title },
    });
    return this.detail(userId, id);
  }

  async update(userId: string, eventId: string, input: UpdateEventInput): Promise<EventDetail> {
    const event = await this.prisma.event.findFirst({
      where: { id: eventId, hostId: userId, status: 'PUBLISHED', startsAt: { gt: new Date() } },
      select: { startsAt: true, endsAt: true, title: true, venueText: true },
    });
    if (!event) throw notFound();
    const startsAt = input.startsAt ? new Date(input.startsAt) : event.startsAt;
    const endsAt = input.endsAt ? new Date(input.endsAt) : event.endsAt;
    if (endsAt <= startsAt || (input.startsAt && startsAt.getTime() <= Date.now()))
      throw new BadRequestException({
        code: 'invalid_time',
        message: 'Check the start and end time.',
      });
    const coverKey = input.coverKey
      ? await this.uploads.verify(userId, COVER_FOLDER, input.coverKey)
      : undefined;

    const changed = await this.prisma.event.updateMany({
      // Checked in the same statement, so a seat taken meanwhile is counted.
      where: {
        id: eventId,
        ...(input.capacity === undefined ? {} : { attendeeCount: { lte: input.capacity } }),
      },
      data: {
        title: input.title,
        description: input.description,
        areaText: input.area,
        venueText: input.venue,
        coverKey,
        startsAt,
        endsAt,
        capacity: input.capacity,
      },
    });
    if (changed.count === 0) throw capacityBelowSeats();
    const moved =
      startsAt.getTime() !== event.startsAt.getTime() ||
      (input.venue !== undefined && input.venue !== event.venueText);
    if (moved)
      await this.notifications.notifyManySafely(await this.peopleOf(eventId), {
        type: 'event_changed',
        data: { route: `/events/${eventId}`, name: input.title ?? event.title },
      });
    return this.detail(userId, eventId);
  }

  /** Cancelling opens a refund for every verified payment: the host agreed to that. */
  async cancel(userId: string, eventId: string): Promise<void> {
    const { title } = await this.prisma.$transaction(async (tx) => {
      const done = await tx.event.updateMany({
        where: { id: eventId, hostId: userId, status: 'PUBLISHED', endsAt: { gt: new Date() } },
        data: { status: 'CANCELLED' },
      });
      if (done.count === 0) throw notFound();
      await openRefunds(tx, eventId);
      return tx.event.findUniqueOrThrow({ where: { id: eventId }, select: { title: true } });
    });
    await this.notifications.notifyManySafely(await this.peopleOf(eventId), {
      type: 'event_cancelled',
      data: { route: `/events/${eventId}`, name: title },
    });
  }

  /** The host is leaving for good: nobody is left holding a ticket for something that will not happen. */
  async cancelAllOf(hostId: string): Promise<void> {
    const coming = await this.prisma.event.findMany({
      where: { hostId, status: 'PUBLISHED', endsAt: { gt: new Date() } },
      select: { id: true },
    });
    for (const { id } of coming) await this.cancel(hostId, id);
  }

  /** "Ask someone to come": each connection hears about it at most once a day. */
  async invite(userId: string, eventId: string, userIds: string[]): Promise<{ invited: number }> {
    const event = await this.assertVisible(userId, eventId);
    if (event.status !== 'PUBLISHED' || event.over)
      throw new ConflictException({
        code: 'registration_closed',
        message: 'Registration is closed.',
      });
    const friends = await this.connections.friendsAmong(userId, [...new Set(userIds)]);
    if (friends.length === 0)
      throw new BadRequestException({
        code: 'can_only_invite_friends',
        message: 'You can only ask people you are connected with.',
      });
    const { displayName } = await this.prisma.user.findUniqueOrThrow({
      where: { id: userId },
      select: { displayName: true },
    });
    await Promise.all(
      friends.map((friendId) =>
        this.notifications.notifyOnceSafely(
          friendId,
          {
            type: 'event_invite',
            data: { route: `/events/${eventId}`, person: displayName, name: event.title },
          },
          { key: `event_invite:${eventId}:${userId}`, withinMs: 86_400_000 },
        ),
      ),
    );
    return { invited: friends.length };
  }

  async answerCoHost(
    userId: string,
    eventId: string,
    decision: 'accept' | 'decline',
  ): Promise<void> {
    await this.assertVisible(userId, eventId);
    const moved = await this.prisma.eventCoHost.updateMany({
      where: { eventId, userId, status: 'REQUESTED' },
      data: { status: decision === 'accept' ? 'JOINED' : 'DECLINED' },
    });
    if (moved.count === 0)
      throw new NotFoundException({
        code: 'invite_not_found',
        message: 'This invitation is gone.',
      });
  }

  async report(userId: string, eventId: string, reason: string, details?: string): Promise<void> {
    const event = await this.assertVisible(userId, eventId);
    if (event.hostId === userId)
      throw new BadRequestException({
        code: 'cannot_report_self',
        message: 'You cannot report your own event.',
      });
    await this.reports.file(userId, 'EVENT', eventId, reason, details);
  }

  // ── Reading ─────────────────────────────────────────────────────────────────────

  /** My city's events (or one circle's). Upcoming soonest first; past most recent first. */
  async list(viewerId: string, query: EventListQuery): Promise<Page<EventCard>> {
    const past = query.when === 'past';
    const scope: Prisma.EventWhereInput[] = [
      { status: past ? { not: 'CANCELLED' } : 'PUBLISHED' },
      ...(past ? [{ endsAt: { lte: new Date() } }] : [notOver()]),
      this.hostVisibleTo(viewerId),
    ];
    if (query.circleId) {
      await this.circles.postAccess(viewerId, query.circleId);
      scope.push({ communityId: query.circleId });
    } else if (query.hostId) {
      scope.push({ hostId: query.hostId });
    } else if (!query.going) {
      const { cityId } = await this.prisma.user.findUniqueOrThrow({
        where: { id: viewerId },
        select: { cityId: true },
      });
      if (!cityId) return { items: [], nextCursor: null };
      scope.push({ cityId });
    }
    if (query.going)
      scope.push({
        registrations: { some: { userId: viewerId, status: { in: [...LIVE_REGISTRATIONS] } } },
      });
    if (query.category) scope.push({ category: query.category });
    if (query.q || query.topic)
      scope.push({
        OR: [
          ...(query.q ? matching(query.q) : []),
          ...(query.topic ? TOPIC_EVENTS[query.topic] : []),
        ],
      });
    return this.byStart(viewerId, scope, query, past ? 'desc' : 'asc');
  }

  /** Areas of my city with something coming up, busiest first: shortcuts on the search screen. */
  async areas(viewerId: string) {
    const { cityId } = await this.prisma.user.findUniqueOrThrow({
      where: { id: viewerId },
      select: { cityId: true },
    });
    if (!cityId) return { items: [] };
    // The same for everybody in the city, and it counts all that is coming up there.
    const items = await this.cache.remember(`events:areas:${cityId}`, AREAS_KEPT_S, async () => {
      const rows = await this.prisma.event.groupBy({
        by: ['areaText'],
        where: { cityId, status: 'PUBLISHED', ...notOver() },
        orderBy: [{ _count: { areaText: 'desc' } }, { areaText: 'asc' }],
        take: AREA_LIMIT,
      });
      return rows.map((row) => row.areaText);
    });
    return { items };
  }

  /** Events I run, as host or accepted co-host, newest start first. */
  async hosting(userId: string, query: EventPageQuery): Promise<Page<EventCard>> {
    // Asked first: "mine, or one that has me among its co-hosts" would look at every event there is.
    const helping = await this.prisma.eventCoHost.findMany({
      where: { userId, status: 'JOINED' },
      select: { eventId: true },
    });
    return this.byStart(
      userId,
      [{ OR: [{ hostId: userId }, { id: { in: helping.map((row) => row.eventId) } }] }],
      query,
      'desc',
    );
  }

  /** The events among `ids` that may be shown, in the order given. */
  async visibleByIds(viewerId: string, ids: string[]): Promise<EventCard[]> {
    if (ids.length === 0) return [];
    const rows = await this.prisma.event.findMany({
      where: { id: { in: ids }, status: { not: 'CANCELLED' }, AND: [this.hostVisibleTo(viewerId)] },
      select: eventSelect(viewerId),
    });
    return this.present(viewerId, inOrder(ids, rows));
  }

  async detail(viewerId: string, eventId: string): Promise<EventDetail> {
    await this.assertVisible(viewerId, eventId);
    const [row, more] = await Promise.all([
      this.prisma.event.findUniqueOrThrow({
        where: { id: eventId },
        select: eventSelect(viewerId),
      }),
      this.prisma.event.findUniqueOrThrow({
        where: { id: eventId },
        select: {
          description: true,
          venueText: true,
          requiresApproval: true,
          registrationClosesHoursBefore: true,
          // Kept on the person by every review, so nothing is added up here.
          host: { select: { hostRatingAvg: true, hostRatingCount: true } },
          coHosts: { select: { userId: true, status: true } },
          ticketTypes: {
            orderBy: { position: 'asc' },
            select: { id: true, name: true, priceMinor: true, quantity: true, soldCount: true },
          },
          reviews: { where: { reviewerId: viewerId }, select: { rating: true } },
          registrations: {
            where: { userId: viewerId },
            select: {
              id: true,
              status: true,
              ticketTypeId: true,
              paymentDueAt: true,
              ticketType: { select: { priceMinor: true } },
              payments: {
                orderBy: { createdAt: 'desc' },
                take: 1,
                select: { id: true, status: true },
              },
            },
          },
        },
      }),
    ]);
    const [card] = await this.present(viewerId, [row]);
    if (!card) throw notFound();

    const runs = card.myStatus === 'host' || card.myStatus === 'cohost';
    const seated = card.myStatus === 'confirmed' || card.myStatus === 'attended';
    const accepted = more.coHosts.filter((c) => c.status === 'JOINED').map((c) => c.userId);
    const [people, pendingRequests] = await Promise.all([
      this.summaries.summaries(accepted),
      runs
        ? this.prisma.registration.count({ where: { eventId, status: 'REQUESTED' } })
        : Promise.resolve(0),
    ]);
    const closesAt = new Date(
      row.startsAt.getTime() - more.registrationClosesHoursBefore * 3_600_000,
    );
    const mine = more.registrations[0];

    return {
      ...card,
      description: more.description,
      venue: runs || (seated && row.status === 'PUBLISHED') ? more.venueText : null,
      coHosts: accepted.flatMap((id) => {
        const person = people.get(id);
        return person ? [person] : [];
      }),
      ticketTypes: more.ticketTypes.map((t) => ({
        id: t.id,
        name: t.name,
        priceMinor: t.priceMinor,
        left: t.quantity === null ? null : Math.max(0, t.quantity - t.soldCount),
      })),
      requiresApproval: more.requiresApproval,
      registrationClosesAt: closesAt.toISOString(),
      registrationOpen: card.status === 'PUBLISHED' && closesAt.getTime() > Date.now(),
      started: row.startsAt.getTime() <= Date.now(),
      hostRating: more.host?.hostRatingCount
        ? {
            average: Math.round(Number(more.host.hostRatingAvg) * 10) / 10,
            count: more.host.hostRatingCount,
          }
        : { average: null, count: 0 },
      myRegistration: mine
        ? {
            id: mine.id,
            status: registrationStatus(mine.status),
            ticketTypeId: mine.ticketTypeId,
            priceMinor: mine.ticketType?.priceMinor ?? null,
            paymentDueAt: mine.paymentDueAt?.toISOString() ?? null,
            payment: mine.payments[0] ?? null,
          }
        : null,
      myRating: more.reviews[0]?.rating ?? null,
      coHostInvite: more.coHosts.some((c) => c.userId === viewerId && c.status === 'REQUESTED'),
      pendingRequests,
    };
  }

  /**
   * The one visibility check for a single event, shared by registering, saving and reporting. A
   * cancelled event stays visible to the people who had something to do with it.
   */
  async assertVisible(viewerId: string, eventId: string) {
    const event = await this.prisma.event.findFirst({
      where: {
        id: eventId,
        // Someone holding a seat keeps the page (and the way to a refund) when the host's account is
        // paused, suspended or gone.
        OR: [
          this.hostVisibleTo(viewerId),
          {
            registrations: { some: { userId: viewerId } },
            host: this.blocks.visibleTo(viewerId),
          },
        ],
      },
      select: {
        id: true,
        hostId: true,
        cityId: true,
        title: true,
        status: true,
        startsAt: true,
        endsAt: true,
        audience: true,
        isPaid: true,
        capacity: true,
        attendeeCount: true,
        requiresApproval: true,
        registrationClosesHoursBefore: true,
        minTier: true,
        coHosts: { where: { userId: viewerId }, select: { status: true } },
        registrations: { where: { userId: viewerId }, select: { id: true } },
      },
    });
    if (!event) throw notFound();
    const involved =
      event.hostId === viewerId || event.coHosts.length > 0 || event.registrations.length > 0;
    if (event.status === 'CANCELLED' && !involved) throw notFound();
    return { ...event, over: statusAt(event, Date.now()) !== 'PUBLISHED' };
  }

  /** The host, or a co-host who accepted. */
  async assertRuns(userId: string, eventId: string) {
    const event = await this.assertVisible(userId, eventId);
    if (event.hostId !== userId && event.coHosts[0]?.status !== 'JOINED')
      throw new ForbiddenException({
        code: 'not_event_host',
        message: 'Only the hosts of this event can do that.',
      });
    return event;
  }

  // ── Internals ───────────────────────────────────────────────────────────────────

  /** Hostless events are the platform's own; otherwise the host must be active and not blocked. */
  private hostVisibleTo(viewerId: string): Prisma.EventWhereInput {
    return {
      OR: [{ hostId: null }, { host: { status: 'ACTIVE', ...this.blocks.visibleTo(viewerId) } }],
    };
  }

  /** Everyone with a live seat or request, to be told about a change. */
  private async peopleOf(eventId: string): Promise<string[]> {
    const rows = await this.prisma.registration.findMany({
      where: { eventId, status: { in: [...LIVE_REGISTRATIONS] } },
      select: { userId: true },
      take: 5000,
    });
    return rows.map((r) => r.userId);
  }

  /** A fresh upload of the host's, or (duplicating) the picture of their earlier event. */
  private async coverFor(userId: string, key?: string, duplicatedFromId?: string) {
    const earlier = duplicatedFromId
      ? await this.prisma.event.findFirst({
          where: { id: duplicatedFromId, hostId: userId },
          select: { coverKey: true },
        })
      : null;
    if (duplicatedFromId && !earlier) throw notFound();
    if (!key && earlier) return earlier.coverKey;
    if (!key)
      throw new BadRequestException({ code: 'photo_not_uploaded', message: 'Add a cover.' });
    return this.uploads.verify(userId, COVER_FOLDER, key);
  }

  private async byStart(
    viewerId: string,
    scope: Prisma.EventWhereInput[],
    query: EventPageQuery,
    direction: 'asc' | 'desc',
  ): Promise<Page<EventCard>> {
    const after = query.cursor ? decodeCursor(query.cursor, cursorSchema) : null;
    const beyond = direction === 'asc' ? 'gt' : 'lt';
    const places = await this.prisma.event.findMany({
      where: {
        AND: after
          ? [
              ...scope,
              {
                startsAt: { [`${beyond}e`]: new Date(after.t) },
                OR: [
                  { startsAt: { [beyond]: new Date(after.t) } },
                  { startsAt: new Date(after.t), id: { [beyond]: after.i } },
                ],
              },
            ]
          : scope,
      },
      orderBy: [{ startsAt: direction }, { id: direction }],
      take: query.limit + 1,
      select: { id: true, startsAt: true },
    });
    const slice = places.slice(0, query.limit);
    const last = slice.at(-1);
    return {
      items: await this.present(viewerId, await this.load(viewerId, slice)),
      nextCursor:
        places.length > query.limit && last
          ? encodeCursor({ t: last.startsAt.toISOString(), i: last.id })
          : null,
    };
  }

  private async load(viewerId: string, places: { id: string }[]) {
    if (places.length === 0) return [];
    const ids = places.map((place) => place.id);
    const rows = await this.prisma.event.findMany({
      where: { id: { in: ids } },
      select: eventSelect(viewerId),
    });
    return inOrder(ids, rows);
  }

  /** One grouped query for the finished events of a page; upcoming ones cannot be rated yet. */
  private async ratingsOf(ended: string[]) {
    if (ended.length === 0) return new Map<string, NonNullable<EventCard['rating']>>();
    const groups = await this.prisma.eventReview.groupBy({
      by: ['eventId'],
      where: { eventId: { in: ended } },
      _avg: { rating: true },
      _count: { eventId: true },
    });
    return new Map(
      groups.map((g) => [
        g.eventId,
        { average: Math.round((g._avg.rating ?? 0) * 10) / 10, count: g._count.eventId },
      ]),
    );
  }

  /** The latest words written about each finished event of a page. */
  private async quotesOf(ended: string[]) {
    if (ended.length === 0) return new Map<string, string>();
    const rows = await this.prisma.$queryRaw<{ eventId: string; quote: string }[]>`
      SELECT DISTINCT ON ("eventId") "eventId", left("body", ${QUOTE_LENGTH}) AS "quote"
      FROM "event_reviews"
      WHERE "eventId" = ANY(${ended}::uuid[]) AND "body" IS NOT NULL
      ORDER BY "eventId", "createdAt" DESC`;
    return new Map(rows.map((r) => [r.eventId, r.quote]));
  }

  /** How many people are still waiting for a seat in each coming event of a page. */
  private async pendingOf(coming: string[]) {
    if (coming.length === 0) return new Map<string, number>();
    const groups = await this.prisma.registration.groupBy({
      by: ['eventId'],
      where: {
        eventId: { in: coming },
        status: { in: ['REQUESTED', 'APPROVED', 'PAYMENT_PENDING'] },
      },
      _count: { eventId: true },
    });
    return new Map(groups.map((g) => [g.eventId, g._count.eventId]));
  }

  /** A fixed number of queries for a page, however many events it holds. */
  private async present(viewerId: string, rows: EventRow[]): Promise<EventCard[]> {
    if (rows.length === 0) return [];
    const now = Date.now();
    const ended = rows.filter((r) => r.endsAt.getTime() <= now).map((r) => r.id);
    const coming = rows.filter((r) => r.endsAt.getTime() > now).map((r) => r.id);
    const [people, ratings, quotes, pending] = await Promise.all([
      this.summaries.summaries(rows.flatMap((r) => (r.hostId ? [r.hostId] : []))),
      this.ratingsOf(ended),
      this.quotesOf(ended),
      this.pendingOf(coming),
    ]);
    return Promise.all(
      rows.map(async (row) =>
        toCard(row, {
          rating: ratings.get(row.id) ?? null,
          quote: quotes.get(row.id) ?? null,
          pendingCount: pending.get(row.id) ?? 0,
          viewerId,
          host: (row.hostId ? people.get(row.hostId) : null) ?? null,
          coverUrl: await this.uploads.url(row.coverKey),
          now,
        }),
      ),
    );
  }
}
