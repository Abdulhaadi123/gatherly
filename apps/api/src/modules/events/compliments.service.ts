import { ConflictException, ForbiddenException, Injectable } from '@nestjs/common';
import { type CursorQuery, cursorArgs, toPage } from '../../common/pagination/pagination.js';
import type { ComplimentKind, Prisma } from '../../generated/prisma/client.js';
import { PrismaService } from '../../infrastructure/prisma/prisma.service.js';
import { UserSummaryService } from '../directory/user-summary.service.js';
import { BlocksService } from '../friends/blocks.service.js';
import { paidUp } from '../meet/meet-plus.service.js';
import { NotificationsService } from '../notifications/notifications.service.js';
import { EventsService } from './events.service.js';

/** Compliments are for the days after an event, while people remember each other. */
const OPEN_FOR_MS = 14 * 86_400_000;
const SEATED: Prisma.RegistrationWhereInput = { status: { in: ['CONFIRMED', 'ATTENDED'] } };

/** After an event, something nice to somebody who was there too. One per person per event. */
@Injectable()
export class ComplimentsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly events: EventsService,
    private readonly summaries: UserSummaryService,
    private readonly blocks: BlocksService,
    private readonly notifications: NotificationsService,
  ) {}

  /** The people who were there, with what I already said to each. */
  async people(viewerId: string, eventId: string, query: CursorQuery) {
    await this.assertOpen(viewerId, eventId);
    const rows = await this.prisma.registration.findMany({
      where: {
        eventId,
        userId: { not: viewerId },
        ...SEATED,
        user: { status: 'ACTIVE', ...this.blocks.visibleTo(viewerId) },
      },
      select: { id: true, userId: true },
      ...cursorArgs(query),
    });
    const ids = rows.map((r) => r.userId);
    const [people, given] = await Promise.all([
      this.summaries.summaries(ids),
      this.prisma.eventCompliment.findMany({
        where: { eventId, fromUserId: viewerId, toUserId: { in: ids } },
        select: { toUserId: true, kind: true },
      }),
    ]);
    const mine = new Map(given.map((g) => [g.toUserId, g.kind]));
    const page = toPage(rows, query.limit);
    return {
      items: page.items.flatMap(({ userId }) => {
        const user = people.get(userId);
        return user ? [{ user, given: mine.get(userId) ?? null }] : [];
      }),
      nextCursor: page.nextCursor,
    };
  }

  async give(fromUserId: string, eventId: string, toUserId: string, kind: ComplimentKind) {
    await this.assertOpen(fromUserId, eventId);
    const there = await this.prisma.registration.count({
      where: {
        eventId,
        userId: toUserId,
        ...SEATED,
        user: { status: 'ACTIVE', ...this.blocks.visibleTo(fromUserId) },
      },
    });
    if (there === 0 || toUserId === fromUserId) throw this.notOpen();
    const given = await this.prisma.eventCompliment.createMany({
      data: [{ eventId, fromUserId, toUserId, kind }],
      skipDuplicates: true,
    });
    if (given.count === 0)
      throw new ConflictException({
        code: 'already_complimented',
        message: 'You already gave them a compliment.',
      });
    // Who it was is not in the notification: that is for Premium.
    await this.notifications.notifySafely(toUserId, {
      type: 'event_compliment',
      data: { route: '/compliments', kind },
    });
  }

  async received(viewerId: string, query: CursorQuery) {
    const [rows, seesWho] = await Promise.all([
      this.prisma.eventCompliment.findMany({
        where: { toUserId: viewerId, fromUser: this.blocks.visibleTo(viewerId) },
        select: {
          id: true,
          kind: true,
          fromUserId: true,
          createdAt: true,
          event: { select: { id: true, title: true } },
        },
        ...cursorArgs(query),
      }),
      this.prisma.subscription.count({ where: { userId: viewerId, plan: 'PREMIUM', ...paidUp() } }),
    ]);
    const people = await this.summaries.summaries(seesWho > 0 ? rows.map((r) => r.fromUserId) : []);
    return {
      ...toPage(rows, query.limit, (row) => ({
        id: row.id,
        kind: row.kind,
        event: row.event,
        createdAt: row.createdAt.toISOString(),
        from: people.get(row.fromUserId) ?? null,
      })),
      seesWho: seesWho > 0,
    };
  }

  private async assertOpen(userId: string, eventId: string): Promise<void> {
    await this.events.assertVisible(userId, eventId);
    const now = Date.now();
    const seat = await this.prisma.registration.count({
      where: {
        eventId,
        userId,
        ...SEATED,
        event: {
          status: 'PUBLISHED',
          endsAt: { lte: new Date(now), gt: new Date(now - OPEN_FOR_MS) },
        },
      },
    });
    if (seat === 0) throw this.notOpen();
  }

  private notOpen() {
    return new ForbiddenException({
      code: 'cannot_compliment',
      message: 'Compliments are for people who were at the event, in the two weeks after it.',
    });
  }
}
