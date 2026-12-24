import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  HttpException,
  HttpStatus,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { z } from 'zod';
import { decodeCursor, encodeCursor } from '../../common/pagination/keyset.js';
import { isUniqueViolation } from '../../common/prisma/errors.js';
import { ageOn } from '../../common/utils/age.js';
import { roughly } from '../../common/utils/geo.js';
import type { Env } from '../../config/env.schema.js';
import type { Prisma } from '../../generated/prisma/client.js';
import { PrismaService } from '../../infrastructure/prisma/prisma.service.js';
import { ConversationsService } from '../chat/conversations.service.js';
import { MessagesService } from '../chat/messages.service.js';
import { UserSummaryService } from '../directory/user-summary.service.js';
import { BlocksService } from '../friends/blocks.service.js';
import { ConnectionsService } from '../friends/connections.service.js';
import { NotificationsService } from '../notifications/notifications.service.js';
import { MeetCardsService } from './meet-cards.service.js';
import { MeetPlusService, paidUp } from './meet-plus.service.js';
import { MeetTravelService, TRIAL_MS } from './meet-travel.service.js';
import type {
  DeckQuery,
  MeetLocation,
  MeetMessageInput,
  MeetPeople,
  MeetPeopleQuery,
  MeetStatus,
  SwipeInput,
  SwipeResult,
} from './meet.schemas.js';

const DAY_MS = 86_400_000;
/** Profile viewers go back this far. */
const VIEWS_KEPT_MS = 30 * DAY_MS;
/** Premium's messages without matching. */
const MESSAGES_A_MONTH = 10;
/** Boosted people never fill more than this much of one deck. */
const BOOSTED_PER_DECK = 3;
const cursorSchema = z.object({ t: z.iso.datetime(), i: z.uuid() });

const notFound = () =>
  new NotFoundException({ code: 'user_not_found', message: 'User not found.' });

/** Meet: the deck, liking and passing, matches, and who liked or looked. */
@Injectable()
export class MeetService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly cards: MeetCardsService,
    private readonly plus: MeetPlusService,
    private readonly blocks: BlocksService,
    private readonly connections: ConnectionsService,
    private readonly conversations: ConversationsService,
    private readonly messages: MessagesService,
    private readonly travel: MeetTravelService,
    private readonly summaries: UserSummaryService,
    private readonly notifications: NotificationsService,
    private readonly config: ConfigService<Env, true>,
  ) {}

  async status(userId: string): Promise<MeetStatus> {
    const [me, plus, boost, likedYouCount, viewersCount] = await Promise.all([
      this.me(userId),
      this.plus.plusOf(userId),
      this.plus.boostOf(userId),
      this.prisma.meetSwipe.count({ where: this.likesAwaiting(userId) }),
      this.prisma.profileView.count({ where: this.viewsOf(userId) }),
    ]);
    const premium = plus?.plan === 'premium';
    const [likesLeft, messagesLeft, trip] = await Promise.all([
      this.likesLeft(userId, plus),
      premium ? this.messagesLeft(userId) : 0,
      this.travel.state(userId, premium, 'en'),
    ]);
    return {
      visible: me.visible,
      hasPhoto: me.hasPhoto,
      likesLeft,
      messagesLeft,
      likedYouCount,
      viewersCount,
      plus,
      ...boost,
      travel: trip.travel,
      travelTrialAvailable: trip.trialAvailable,
    };
  }

  /** The next people to show: anyone boosted to me first, then the most recently active. */
  async deck(userId: string, query: DeckQuery) {
    const [me, plus] = await Promise.all([this.me(userId), this.plus.plusOf(userId)]);
    const { travel } = await this.travel.state(userId, plus?.plan === 'premium', query.lang);
    const cityId = travel?.cityId ?? me.cityId;
    if (!me.hasPhoto || !cityId) return { items: [] };
    const eligible = this.shownTo(userId);
    const now = new Date();
    const audiences = [
      'EVERYONE' as const,
      ...(me.gender === 'FEMALE' ? ['WOMEN' as const] : []),
      ...(me.gender === 'MALE' ? ['MEN' as const] : []),
    ];
    const ageFits: Prisma.MeetBoostWhereInput[] =
      me.age === null
        ? [{ minAge: null, maxAge: null }]
        : [
            { OR: [{ minAge: null }, { minAge: { lte: me.age } }] },
            { OR: [{ maxAge: null }, { maxAge: { gte: me.age } }] },
          ];
    const boosted = await this.prisma.meetBoost.findMany({
      where: {
        startsAt: { lte: now },
        endsAt: { gt: now },
        audience: { in: audiences },
        AND: ageFits,
        user: { AND: [eligible, { OR: [{ cityId }, this.travellingTo(cityId)] }] },
      },
      // The least shown first, so several boosts share the top of decks.
      orderBy: [{ impressions: 'asc' }, { id: 'asc' }],
      take: Math.min(BOOSTED_PER_DECK, query.limit),
      select: { id: true, userId: true },
    });
    const boostedIds = boosted.map((b) => b.userId);
    const rest = await this.mostRecent(
      [eligible, { id: { notIn: boostedIds } }],
      cityId,
      query.limit - boosted.length,
    );
    if (boosted.length > 0)
      await this.prisma.meetBoost.updateMany({
        where: { id: { in: boosted.map((b) => b.id) } },
        data: { impressions: { increment: 1 } },
      });
    const ids = [...boostedIds, ...rest.map((u) => u.id)];
    return { items: await this.cards.cards(ids, query.lang, userId) };
  }

  /** A Premium first message to someone who has not matched: their chat opens for both. */
  async message(userId: string, input: MeetMessageInput): Promise<{ conversationId: string }> {
    const { targetId, body } = input;
    const plus = await this.plus.plusOf(userId);
    if (plus?.plan !== 'premium')
      throw new ForbiddenException({
        code: 'premium_required',
        message: 'Messaging before a match is part of Meet Premium.',
      });
    const friends = await this.connections.friendsAmong(userId, [targetId]);
    let conversationId: string | null = null;
    let introduce = false;
    if (friends.length === 0) {
      await this.assertTakesMessages(userId, targetId);
      if ((await this.messagesLeft(userId)) <= 0)
        throw new HttpException(
          { code: 'messages_used_up', message: 'No messages left this month.' },
          HttpStatus.TOO_MANY_REQUESTS,
        );
      // Writing to someone is liking them: it checks they may be seen, and can complete a match.
      const liked = await this.swipe(userId, { targetId, direction: 'like' }, { quiet: true });
      conversationId = liked.conversationId;
      introduce = !liked.matched;
    }
    conversationId ??= await this.prisma.$transaction((tx) =>
      this.conversations.ensureDirect(tx, userId, targetId),
    );
    if (introduce)
      await this.prisma.conversation.updateMany({
        where: { id: conversationId, introducedById: null },
        data: { introducedById: userId, introducedAt: new Date() },
      });
    await this.messages.send(userId, conversationId, { kind: 'TEXT', body });
    return { conversationId };
  }

  async swipe(
    userId: string,
    input: SwipeInput,
    options: { quiet?: boolean } = {},
  ): Promise<SwipeResult> {
    const { targetId } = input;
    if (targetId === userId)
      throw new BadRequestException({
        code: 'cannot_swipe_self',
        message: 'That is your own profile.',
      });
    const me = await this.me(userId);
    if (!me.hasPhoto)
      throw new ForbiddenException({ code: 'photo_required', message: 'Add a main photo first.' });

    const [target, theirs, mine, friends, plus] = await Promise.all([
      this.prisma.user.findFirst({
        where: { id: targetId, status: 'ACTIVE', ...this.blocks.visibleTo(userId) },
        select: { settings: { select: { showOnMeet: true } } },
      }),
      this.swipeOf(targetId, userId),
      this.swipeOf(userId, targetId),
      this.connections.friendsAmong(userId, [targetId]),
      this.plus.plusOf(userId),
    ]);
    // Someone hidden from Meet can still be answered by the people they already liked.
    if (!target || (theirs !== 'LIKE' && target.settings?.showOnMeet === false)) throw notFound();
    let likesLeft = await this.likesLeft(userId, plus);
    if (friends.length > 0) {
      const room = await this.matchedRoom(userId, targetId);
      if (room) return { matched: true, conversationId: room, likesLeft };
      throw new ConflictException({
        code: 'already_connected',
        message: 'You are already connected.',
      });
    }

    const direction = input.direction === 'like' ? ('LIKE' as const) : ('PASS' as const);
    const newLike = direction === 'LIKE' && mine !== 'LIKE';
    if (newLike && likesLeft !== null && likesLeft <= 0)
      throw new HttpException(
        { code: 'likes_used_up', message: 'No likes left for now.' },
        HttpStatus.TOO_MANY_REQUESTS,
      );
    if (mine !== direction)
      await this.prisma.meetSwipe.upsert({
        where: { swiperId_targetId: { swiperId: userId, targetId } },
        create: { swiperId: userId, targetId, direction },
        update: { direction, createdAt: new Date() },
      });
    // What a boosted person's card brought them.
    if (mine !== direction)
      await this.prisma.meetBoost.updateMany({
        where: { userId: targetId, endsAt: { gt: new Date() } },
        data:
          direction === 'LIKE'
            ? { likesGained: { increment: 1 } }
            : { passesGained: { increment: 1 } },
      });
    if (direction === 'PASS') return { matched: false, conversationId: null, likesLeft };
    if (newLike && likesLeft !== null) likesLeft -= 1;

    // Read only after my like is committed: of two people liking at once, at least one sees both.
    if ((await this.swipeOf(targetId, userId)) !== 'LIKE') {
      if (newLike && !options.quiet)
        await this.notifications.notifyOnceSafely(
          targetId,
          { type: 'meet_like', data: { route: '/meet/liked' } },
          { key: `meet_like:${targetId}`, withinMs: DAY_MS },
        );
      return { matched: false, conversationId: null, likesLeft };
    }
    const conversationId = await this.match(userId, targetId);
    return { matched: true, conversationId, likesLeft };
  }

  /** People who liked me and have no answer yet. Who they are is part of the monthly plan. */
  async likedYou(userId: string, query: MeetPeopleQuery): Promise<MeetPeople> {
    const where = this.likesAwaiting(userId);
    const [count, plus] = await Promise.all([
      this.prisma.meetSwipe.count({ where }),
      this.plus.plusOf(userId),
    ]);
    if (!plus?.seesLikedYou) return { count, locked: true, items: [], nextCursor: null };
    const after = query.cursor ? decodeCursor(query.cursor, cursorSchema) : null;
    const rows = await this.prisma.meetSwipe.findMany({
      where: after
        ? {
            AND: [
              where,
              {
                OR: [
                  { createdAt: { lt: new Date(after.t) } },
                  { createdAt: new Date(after.t), swiperId: { lt: after.i } },
                ],
              },
            ],
          }
        : where,
      orderBy: [{ createdAt: 'desc' }, { swiperId: 'desc' }],
      take: query.limit + 1,
      select: { swiperId: true, createdAt: true },
    });
    return this.people(
      count,
      rows.map((r) => ({ id: r.swiperId, at: r.createdAt })),
      query.limit,
    );
  }

  /** "Profile viewers": the number for everyone, the people with Meet Plus. */
  async viewers(userId: string, query: MeetPeopleQuery): Promise<MeetPeople> {
    const where = this.viewsOf(userId);
    const [count, plus] = await Promise.all([
      this.prisma.profileView.count({ where }),
      this.plus.plusOf(userId),
    ]);
    if (!plus) return { count, locked: true, items: [], nextCursor: null };
    const after = query.cursor ? decodeCursor(query.cursor, cursorSchema) : null;
    const rows = await this.prisma.profileView.findMany({
      where: after
        ? {
            AND: [
              where,
              {
                OR: [
                  { viewedAt: { lt: new Date(after.t) } },
                  { viewedAt: new Date(after.t), viewerId: { lt: after.i } },
                ],
              },
            ],
          }
        : where,
      orderBy: [{ viewedAt: 'desc' }, { viewerId: 'desc' }],
      take: query.limit + 1,
      select: { viewerId: true, viewedAt: true },
    });
    return this.people(
      count,
      rows.map((r) => ({ id: r.viewerId, at: r.viewedAt })),
      query.limit,
    );
  }

  /** Where I am now, kept only while I share my distance. */
  async setLocation(userId: string, at: MeetLocation): Promise<void> {
    const sharing = await this.prisma.userSettings.count({
      where: { userId, shareDistance: true },
    });
    if (!sharing)
      throw new ForbiddenException({
        code: 'distance_off',
        message: 'Turn on "Share my distance" first.',
      });
    await this.prisma.user.update({
      where: { id: userId },
      data: { latitude: roughly(at.latitude), longitude: roughly(at.longitude) },
    });
  }

  /** My own card, as other people see it. */
  async preview(userId: string, lang: 'en' | 'ar') {
    const [card] = await this.cards.cards([userId], lang);
    if (!card) throw notFound();
    // "Recently active" tells others about me; on my own preview it says nothing.
    return { ...card, recentlyActive: false };
  }

  // ── Internals ───────────────────────────────────────────────────────────────────

  /** Whoever liked me first wants to hear from me: writing back is the match itself. */
  private async assertTakesMessages(userId: string, targetId: string): Promise<void> {
    const [closed, theirs] = await Promise.all([
      this.prisma.user.count({
        where: {
          id: targetId,
          status: 'ACTIVE',
          ...this.blocks.visibleTo(userId),
          settings: { messagesBeforeMatch: false },
        },
      }),
      this.swipeOf(targetId, userId),
    ]);
    if (closed > 0 && theirs !== 'LIKE')
      throw new ForbiddenException({
        code: 'messages_after_match',
        message: 'This person takes messages only after a match.',
      });
  }

  private async people(
    count: number,
    rows: { id: string; at: Date }[],
    limit: number,
  ): Promise<MeetPeople> {
    const slice = rows.slice(0, limit);
    const last = slice.at(-1);
    const cards = await this.summaries.summaries(slice.map((r) => r.id));
    return {
      count,
      locked: false,
      items: slice.flatMap((r) => {
        const user = cards.get(r.id);
        return user ? [{ user, at: r.at.toISOString() }] : [];
      }),
      nextCursor:
        rows.length > limit && last ? encodeCursor({ t: last.at.toISOString(), i: last.id }) : null,
    };
  }

  private async me(userId: string) {
    const user = await this.prisma.user.findUniqueOrThrow({
      where: { id: userId },
      select: {
        cityId: true,
        gender: true,
        dateOfBirth: true,
        settings: { select: { showOnMeet: true } },
        photos: { where: { isMain: true, status: 'APPROVED' }, select: { id: true }, take: 1 },
      },
    });
    return {
      cityId: user.cityId,
      gender: user.gender,
      age: user.dateOfBirth ? ageOn(user.dateOfBirth) : null,
      visible: user.settings?.showOnMeet ?? true,
      hasPhoto: user.photos.length > 0,
    };
  }

  /**
   * The most recently active of those in a city. Residents and visitors are read apart: joined by
   * "or", the database could not walk the city's index and would sort everybody.
   */
  private async mostRecent(where: Prisma.UserWhereInput[], cityId: string, take: number) {
    if (take <= 0) return [];
    const found = await Promise.all(
      [{ cityId }, this.travellingTo(cityId)].map((place) =>
        this.prisma.user.findMany({
          where: { AND: [...where, place] },
          orderBy: [{ lastActiveAt: { sort: 'desc', nulls: 'last' } }, { id: 'desc' }],
          take,
          select: { id: true, lastActiveAt: true },
        }),
      ),
    );
    const byId = new Map(found.flat().map((user) => [user.id, user]));
    const at = (user: { lastActiveAt: Date | null }) => user.lastActiveAt?.getTime() ?? 0;
    return [...byId.values()]
      .sort((a, b) => at(b) - at(a) || b.id.localeCompare(a.id))
      .slice(0, take);
  }

  /** People whose Travel Mode is in this city now. */
  private travellingTo(cityId: string): Prisma.UserWhereInput {
    const freeDay = new Date(Date.now() - TRIAL_MS);
    return {
      meetTravel: {
        is: {
          cityId,
          OR: [
            { trialStartedAt: { gt: freeDay } },
            { user: { subscriptions: { some: { plan: 'PREMIUM', ...paidUp() } } } },
          ],
        },
      },
    };
  }

  /**
   * Who may appear in this person's deck, wherever they are: shown on Meet, or hidden but having
   * liked this person, and not yet answered.
   */
  private shownTo(userId: string): Prisma.UserWhereInput {
    return {
      status: 'ACTIVE',
      photos: { some: { isMain: true, status: 'APPROVED' } },
      AND: [
        { id: { not: userId } },
        {
          OR: [
            { settings: { is: null } },
            { settings: { is: { showOnMeet: true } } },
            { swipesMade: { some: { targetId: userId, direction: 'LIKE' } } },
          ],
        },
        this.blocks.visibleTo(userId),
        { NOT: this.connections.friendOf(userId) },
        { swipesReceived: { none: { swiperId: userId } } },
      ],
    };
  }

  private likesAwaiting(userId: string): Prisma.MeetSwipeWhereInput {
    return {
      targetId: userId,
      direction: 'LIKE',
      swiper: {
        status: 'ACTIVE',
        AND: [
          this.blocks.visibleTo(userId),
          { NOT: this.connections.friendOf(userId) },
          { swipesReceived: { none: { swiperId: userId } } },
        ],
      },
    };
  }

  private viewsOf(userId: string): Prisma.ProfileViewWhereInput {
    return {
      viewedId: userId,
      viewedAt: { gt: new Date(Date.now() - VIEWS_KEPT_MS) },
      viewer: { status: 'ACTIVE', ...this.blocks.visibleTo(userId) },
    };
  }

  /** Null when there is no limit. */
  private async likesLeft(userId: string, plus: MeetStatus['plus']): Promise<number | null> {
    if (plus?.plan === 'premium') return null;
    const limit = this.config.get(plus ? 'MEET_PLUS_LIKES_PER_DAY' : 'MEET_FREE_LIKES_PER_DAY', {
      infer: true,
    });
    const used = await this.prisma.meetSwipe.count({
      where: {
        swiperId: userId,
        direction: 'LIKE',
        createdAt: { gt: new Date(Date.now() - DAY_MS) },
      },
    });
    return Math.max(0, limit - used);
  }

  private async messagesLeft(userId: string): Promise<number> {
    const used = await this.prisma.conversation.count({
      where: { introducedById: userId, introducedAt: { gt: new Date(Date.now() - 30 * DAY_MS) } },
    });
    return Math.max(0, MESSAGES_A_MONTH - used);
  }

  private async swipeOf(swiperId: string, targetId: string) {
    const row = await this.prisma.meetSwipe.findUnique({
      where: { swiperId_targetId: { swiperId, targetId } },
      select: { direction: true },
    });
    return row?.direction ?? null;
  }

  private async matchedRoom(a: string, b: string): Promise<string | null> {
    const [userAId, userBId] = [a, b].sort() as [string, string];
    const match = await this.prisma.match.findUnique({
      where: { userAId_userBId: { userAId, userBId } },
      select: { conversationId: true },
    });
    return match?.conversationId ?? null;
  }

  /** Two likes make two people connected, with a chat to say hello in. */
  private async match(userId: string, otherId: string): Promise<string> {
    const existing = await this.matchedRoom(userId, otherId);
    if (existing) return existing;
    const [userAId, userBId] = [userId, otherId].sort() as [string, string];
    let conversationId: string;
    try {
      conversationId = await this.prisma.$transaction(async (tx) => {
        const room = await this.conversations.ensureDirect(tx, userId, otherId);
        await this.connections.connect(tx, userId, otherId);
        await tx.match.create({ data: { userAId, userBId, conversationId: room } });
        return room;
      });
    } catch (error) {
      // Both liked at the same moment and the other request made the match first.
      if (!isUniqueViolation(error)) throw error;
      const made = await this.matchedRoom(userId, otherId);
      if (!made) throw error;
      return made;
    }
    const me = await this.prisma.user.findUniqueOrThrow({
      where: { id: userId },
      select: { displayName: true },
    });
    await this.notifications.notifySafely(otherId, {
      type: 'meet_match',
      data: { route: `/chats/${conversationId}`, person: me.displayName, userId },
    });
    return conversationId;
  }
}
