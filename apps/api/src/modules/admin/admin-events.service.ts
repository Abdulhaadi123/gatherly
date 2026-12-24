import { Injectable, NotFoundException } from '@nestjs/common';
import { cursorArgs, toPage } from '../../common/pagination/pagination.js';
import { contains } from '../../common/prisma/search.js';
import { PrismaService } from '../../infrastructure/prisma/prisma.service.js';
import { openRefunds } from '../events/cancel-event.js';
import { NotificationsService } from '../notifications/notifications.service.js';
import type { AdminEventListQuery } from './admin-events.schemas.js';
import { AuditService } from './audit.service.js';

interface Actor {
  adminId: string;
  ip?: string;
}

const notLive = () =>
  new NotFoundException({ code: 'event_not_found', message: 'This event is not live.' });

/** Looking over events: featuring them and taking one down. */
@Injectable()
export class AdminEventsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly notifications: NotificationsService,
  ) {}

  async list(query: AdminEventListQuery) {
    const rows = await this.prisma.event.findMany({
      where: {
        endsAt: query.when === 'past' ? { lte: new Date() } : { gt: new Date() },
        title: query.q ? contains(query.q) : undefined,
      },
      select: {
        id: true,
        title: true,
        startsAt: true,
        status: true,
        isPaid: true,
        isFeatured: true,
        minTier: true,
        attendeeCount: true,
        city: { select: { name: true } },
        host: { select: { id: true, displayName: true, email: true } },
      },
      ...cursorArgs(query),
    });
    // One grouped query for the page, not one per event.
    const reports = await this.prisma.report.groupBy({
      by: ['targetId'],
      where: {
        targetType: 'EVENT',
        targetId: { in: rows.map((r) => r.id) },
        status: { in: ['OPEN', 'REVIEWING'] },
      },
      _count: { _all: true },
    });
    const reported = new Map(reports.map((r) => [r.targetId, r._count._all]));
    return toPage(rows, query.limit, (r) => ({
      id: r.id,
      title: r.title,
      host: r.host,
      city: r.city.name,
      startsAt: r.startsAt.toISOString(),
      status: r.status,
      isPaid: r.isPaid,
      isFeatured: r.isFeatured,
      tier: r.minTier,
      attendeeCount: r.attendeeCount,
      openReports: reported.get(r.id) ?? 0,
    }));
  }

  async feature(actor: Actor, eventId: string, featured: boolean) {
    const moved = await this.prisma.event.updateMany({
      where: { id: eventId, status: 'PUBLISHED' },
      data: { isFeatured: featured },
    });
    if (moved.count === 0) throw notLive();
    await this.audit.entry({
      adminId: actor.adminId,
      action: featured ? 'event.feature' : 'event.unfeature',
      entityType: 'event',
      entityId: eventId,
      ip: actor.ip,
    });
    return { ok: true as const };
  }

  /** Cancels an event, opens refunds for what was paid and tells everyone with a seat. */
  async cancel(actor: Actor, eventId: string, reason?: string) {
    const event = await this.prisma.$transaction(async (tx) => {
      const moved = await tx.event.updateMany({
        where: { id: eventId, status: 'PUBLISHED' },
        data: { status: 'CANCELLED' },
      });
      if (moved.count === 0) throw notLive();
      await openRefunds(tx, eventId);
      await this.audit.entry(
        {
          adminId: actor.adminId,
          action: 'event.cancel',
          entityType: 'event',
          entityId: eventId,
          metadata: { reason },
          ip: actor.ip,
        },
        tx,
      );
      return tx.event.findUniqueOrThrow({
        where: { id: eventId },
        select: {
          title: true,
          hostId: true,
          registrations: {
            where: { status: { in: ['REQUESTED', 'PAYMENT_PENDING', 'CONFIRMED'] } },
            select: { userId: true },
            take: 5000,
          },
        },
      });
    });
    await this.notifications.notifyManySafely(
      [...(event.hostId ? [event.hostId] : []), ...event.registrations.map((r) => r.userId)],
      { type: 'event_cancelled', data: { route: `/events/${eventId}`, name: event.title } },
    );
    return { ok: true as const };
  }
}
