import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { Page } from '../../common/pagination/pagination.js';
import { Prisma, type RegistrationStatus } from '../../generated/prisma/client.js';
import { PrismaService } from '../../infrastructure/prisma/prisma.service.js';
import { type UserSummary, UserSummaryService } from '../directory/user-summary.service.js';
import { NotificationsService } from '../notifications/notifications.service.js';
import { registrationStatus } from './events.mapper.js';
import type { AttendeeQuery } from './events.schemas.js';
import { EventsService } from './events.service.js';
import {
  claimSeat,
  lockRegistration,
  releaseOverdueSeats,
  releaseSeat,
  SeatTaken,
} from './seats.js';

/** How long an unpaid ticket keeps its seat once someone else needs it. */
export const PAYMENT_HOURS = 24;

const noRequest = () =>
  new NotFoundException({ code: 'request_not_found', message: 'This request is no longer there.' });
const underReview = () =>
  new ConflictException({
    code: 'payment_under_review',
    message: 'We are checking your payment. Ask for a refund once it is confirmed.',
  });
const over = () =>
  new ConflictException({ code: 'registration_closed', message: 'Registration is closed.' });

/** Asking for a seat, the hosts' answer, and giving a seat up. */
@Injectable()
export class RegistrationsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly events: EventsService,
    private readonly summaries: UserSummaryService,
    private readonly notifications: NotificationsService,
  ) {}

  /**
   * RSVP or ask for a ticket. One row per person per event, so asking twice (or two taps at once)
   * reports where the first one stands.
   */
  async register(userId: string, eventId: string, ticketTypeId?: string) {
    const event = await this.events.assertVisible(userId, eventId);
    if (event.hostId === userId || event.coHosts[0]?.status === 'JOINED')
      throw new BadRequestException({ code: 'own_event', message: 'You are hosting this event.' });

    const where = { eventId_userId: { eventId, userId } };
    const existing = await this.prisma.registration.findUnique({
      where,
      select: { id: true, status: true },
    });
    // A "no" stays a no; anything still live is simply reported back.
    // Someone whose money was returned may ask again; that payment stays in the books.
    const gone = existing?.status === 'CANCELLED' || existing?.status === 'REFUNDED';
    if (existing && !gone) return this.result(existing);

    const closesAt = event.startsAt.getTime() - event.registrationClosesHoursBefore * 3_600_000;
    if (event.status !== 'PUBLISHED' || event.over || closesAt <= Date.now()) throw over();
    const me = await this.prisma.user.findUniqueOrThrow({
      where: { id: userId },
      select: { gender: true, tier: true, displayName: true },
    });
    const wanted = { MEN_ONLY: 'MALE', WOMEN_ONLY: 'FEMALE', EVERYONE: null }[event.audience];
    if (wanted && me.gender !== wanted)
      throw new ForbiddenException({
        code: 'event_not_for_you',
        message: 'This event is not open to your profile.',
      });
    if (event.minTier && me.tier > event.minTier)
      throw new ForbiddenException({
        code: 'event_other_tier',
        message: `This event is for Tier ${event.minTier} members only.`,
      });
    const type = event.isPaid ? await this.ticketType(eventId, ticketTypeId) : null;

    const held = !event.requiresApproval;
    // Most of a crowd comes after the last seat has gone: they need no transaction to hear it. Unpaid
    // seats of a paid event may have run out of time, which is looked at further down.
    if (held && !event.isPaid && event.capacity !== null && event.attendeeCount >= event.capacity)
      throw full(new SeatTaken('event'));
    const data = {
      status: !held
        ? ('REQUESTED' as const)
        : event.isPaid
          ? ('PAYMENT_PENDING' as const)
          : ('CONFIRMED' as const),
      ticketTypeId: type,
      requestedAt: new Date(),
      approvedAt: null,
      confirmedAt: held && !event.isPaid ? new Date() : null,
      cancelledAt: null,
      paymentDueAt: held && event.isPaid ? dueDate() : null,
    };

    try {
      const row = await this.withSeats(eventId, async (tx) => {
        if (held) await claimSeat(tx, eventId, type);
        const select = { id: true, status: true } as const;
        if (!existing)
          return tx.registration.create({ data: { eventId, userId, ...data }, select });
        const revived = await tx.registration.updateMany({
          where: { id: existing.id, status: { in: ['CANCELLED', 'REFUNDED'] } },
          data,
        });
        // Another tap got there first: undo the seat by rolling back.
        if (revived.count === 0) throw new Raced();
        return tx.registration.findUniqueOrThrow({ where: { id: existing.id }, select });
      });
      if (!held && event.hostId)
        await this.notifications.notifyOnceSafely(
          event.hostId,
          {
            type: 'event_join_request',
            data: { route: `/events/${eventId}`, person: me.displayName, name: event.title },
          },
          { key: `event_join:${eventId}:${userId}`, withinMs: 86_400_000 },
        );
      return this.result(row);
    } catch (error) {
      const duplicate =
        error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002';
      if (!duplicate && !(error instanceof Raced)) throw error;
      return this.result(
        await this.prisma.registration.findUniqueOrThrow({
          where,
          select: { id: true, status: true },
        }),
      );
    }
  }

  /** Take back a request or give up a seat. A paid seat is only given up through a refund. */
  async leave(userId: string, eventId: string) {
    const mine = await this.prisma.registration.findUnique({
      where: { eventId_userId: { eventId, userId } },
      select: {
        id: true,
        status: true,
        ticketTypeId: true,
        event: { select: { isPaid: true, startsAt: true } },
        payments: {
          where: { status: { in: ['SUBMITTED', 'VERIFIED'] } },
          select: { status: true },
        },
      },
    });
    if (!mine) throw noRequest();
    if (mine.event.startsAt.getTime() <= Date.now()) throw over();
    if (mine.payments.some((p) => p.status === 'SUBMITTED')) throw underReview();
    if (mine.event.isPaid && mine.status === 'CONFIRMED')
      throw new ConflictException({
        code: 'use_refund',
        message: 'This ticket is paid. Ask for a refund instead.',
      });
    if (mine.status === 'DECLINED' || mine.status === 'CANCELLED') return this.result(mine);

    await this.giveUp({ ...mine, eventId });
    return this.result({ id: mine.id, status: 'CANCELLED' as const });
  }

  /**
   * Someone is leaving for good: their seats at coming events go to others. Seats with money behind
   * them stay as they are, for the finance desk.
   */
  async giveUpAll(userId: string): Promise<void> {
    const seats = await this.prisma.registration.findMany({
      where: {
        userId,
        status: { in: ['REQUESTED', 'APPROVED', 'PAYMENT_PENDING', 'CONFIRMED'] },
        event: { startsAt: { gt: new Date() } },
        payments: { none: { status: { in: ['SUBMITTED', 'VERIFIED'] } } },
      },
      select: { id: true, status: true, ticketTypeId: true, eventId: true },
    });
    for (const seat of seats) await this.giveUp(seat);
  }

  private async giveUp(seat: {
    id: string;
    status: RegistrationStatus;
    ticketTypeId: string | null;
    eventId: string;
  }): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      await lockRegistration(tx, seat.id);
      const sent = await tx.payment.count({
        where: { registrationId: seat.id, status: 'SUBMITTED' },
      });
      if (sent > 0) throw underReview();
      const moved = await tx.registration.updateMany({
        where: { id: seat.id, status: seat.status },
        data: { status: 'CANCELLED', cancelledAt: new Date(), paymentDueAt: null },
      });
      if (moved.count === 1 && seat.status !== 'REQUESTED')
        await releaseSeat(tx, seat.eventId, seat.ticketTypeId);
    });
  }

  async decide(
    userId: string,
    eventId: string,
    registrationId: string,
    decision: 'accept' | 'decline',
  ) {
    const event = await this.events.assertRuns(userId, eventId);
    const row = await this.prisma.registration.findFirst({
      where: { id: registrationId, eventId },
      select: { id: true, userId: true, status: true, ticketTypeId: true },
    });

    if (decision === 'decline') {
      // A request can be refused, and so can a seat still waiting for money.
      if (!row || (row.status !== 'REQUESTED' && row.status !== 'PAYMENT_PENDING'))
        throw noRequest();
      await this.prisma.$transaction(async (tx) => {
        await lockRegistration(tx, row.id);
        const moved = await tx.registration.updateMany({
          where: { id: row.id, status: row.status, payments: { none: { status: 'SUBMITTED' } } },
          data: { status: 'DECLINED', paymentDueAt: null },
        });
        if (moved.count === 0) throw noRequest();
        if (row.status === 'PAYMENT_PENDING') await releaseSeat(tx, eventId, row.ticketTypeId);
      });
      return this.result({ id: row.id, status: 'DECLINED' as const });
    }

    if (!row || row.status !== 'REQUESTED') throw noRequest();
    if (event.over) throw over();
    return this.approve(event, row);
  }

  /** Gives a seat to somebody who asked for one, and tells them. The caller may decide that. */
  async approve(
    event: { id: string; title: string; isPaid: boolean },
    row: { id: string; userId: string; ticketTypeId: string | null },
  ) {
    const status = event.isPaid ? ('PAYMENT_PENDING' as const) : ('CONFIRMED' as const);
    await this.withSeats(event.id, async (tx) => {
      await claimSeat(tx, event.id, row.ticketTypeId);
      const moved = await tx.registration.updateMany({
        where: { id: row.id, status: 'REQUESTED' },
        data: {
          status,
          approvedAt: new Date(),
          confirmedAt: event.isPaid ? null : new Date(),
          paymentDueAt: event.isPaid ? dueDate() : null,
        },
      });
      if (moved.count === 0) throw noRequest();
    });
    await this.notifications.notifySafely(row.userId, {
      type: event.isPaid ? 'event_approved_pay' : 'event_confirmed',
      data: { route: `/events/${event.id}`, name: event.title },
    });
    return this.result({ id: row.id, status });
  }

  /** The guest list, for the hosts only. */
  async attendees(userId: string, eventId: string, query: AttendeeQuery): Promise<Page<Attendee>> {
    await this.events.assertRuns(userId, eventId);
    const rows = await this.prisma.registration.findMany({
      where: {
        eventId,
        status:
          query.status === 'confirmed'
            ? { in: ['CONFIRMED', 'ATTENDED'] }
            : query.status === 'requested'
              ? 'REQUESTED'
              : 'PAYMENT_PENDING',
      },
      orderBy: { id: 'asc' },
      take: query.limit + 1,
      ...(query.cursor ? { cursor: { id: query.cursor }, skip: 1 } : {}),
      select: { id: true, userId: true, status: true, requestedAt: true },
    });
    const slice = rows.slice(0, query.limit);
    const people = await this.summaries.summaries(slice.map((r) => r.userId));
    return {
      items: slice.flatMap((r) => {
        const user = people.get(r.userId);
        return user
          ? [
              {
                registrationId: r.id,
                user,
                status: registrationStatus(r.status),
                requestedAt: r.requestedAt.toISOString(),
              },
            ]
          : [];
      }),
      nextCursor: rows.length > query.limit ? (slice.at(-1)?.id ?? null) : null,
    };
  }

  // ── Internals ───────────────────────────────────────────────────────────────────

  private result(row: { id: string; status: Parameters<typeof registrationStatus>[0] }) {
    return { id: row.id, status: registrationStatus(row.status) };
  }

  private async ticketType(eventId: string, ticketTypeId?: string): Promise<string> {
    const found = ticketTypeId
      ? await this.prisma.ticketType.count({ where: { id: ticketTypeId, eventId } })
      : 0;
    if (!ticketTypeId || found === 0)
      throw new BadRequestException({ code: 'ticket_type_required', message: 'Choose a ticket.' });
    return ticketTypeId;
  }

  /**
   * Runs `work` in one transaction. If the event is full, seats held for tickets nobody paid for
   * in time are given up and it is tried once more.
   */
  private async withSeats<T>(
    eventId: string,
    work: (tx: Prisma.TransactionClient) => Promise<T>,
  ): Promise<T> {
    try {
      return await this.prisma.$transaction(work);
    } catch (error) {
      if (!(error instanceof SeatTaken)) throw error;
      if ((await releaseOverdueSeats(this.prisma, eventId)) === 0) throw full(error);
      try {
        return await this.prisma.$transaction(work);
      } catch (again) {
        throw again instanceof SeatTaken ? full(again) : again;
      }
    }
  }
}

class Raced extends Error {}

export interface Attendee {
  registrationId: string;
  user: UserSummary;
  status: ReturnType<typeof registrationStatus>;
  requestedAt: string;
}

const dueDate = () => new Date(Date.now() + PAYMENT_HOURS * 3_600_000);

const full = (error: SeatTaken) =>
  new ConflictException(
    error.what === 'ticket'
      ? { code: 'ticket_sold_out', message: 'This ticket is sold out.' }
      : { code: 'event_full', message: 'Every seat is taken.' },
  );
