import { ConflictException, ForbiddenException, Injectable } from '@nestjs/common';
import type { CursorQuery } from '../../common/pagination/pagination.js';
import { cursorArgs, toPage } from '../../common/pagination/pagination.js';
import { PrismaService } from '../../infrastructure/prisma/prisma.service.js';
import { UserSummaryService } from '../directory/user-summary.service.js';
import { BlocksService } from '../friends/blocks.service.js';
import { EventsService } from './events.service.js';

const TOP_HOSTS = 10;

/** Ratings of hosts by the people who were there. */
@Injectable()
export class ReviewsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly events: EventsService,
    private readonly summaries: UserSummaryService,
    private readonly blocks: BlocksService,
  ) {}

  /** One rating per person per event, only after it ended and only with a confirmed seat. */
  async add(userId: string, eventId: string, rating: number, body?: string): Promise<void> {
    const event = await this.events.assertVisible(userId, eventId);
    const attended = await this.prisma.registration.count({
      where: { eventId, userId, status: { in: ['CONFIRMED', 'ATTENDED'] } },
    });
    if (!event.hostId || event.status !== 'PUBLISHED' || !event.over || attended === 0)
      throw new ForbiddenException({
        code: 'cannot_review',
        message: 'You can rate the host after an event you attended.',
      });
    const added = await this.prisma.eventReview.createMany({
      data: [{ eventId, reviewerId: userId, hostId: event.hostId, rating, body: body || null }],
      skipDuplicates: true,
    });
    if (added.count === 0)
      throw new ConflictException({ code: 'already_reviewed', message: 'You already rated this.' });
  }

  /** What people said about this event's host, across all their events. */
  async ofHost(viewerId: string, eventId: string, query: CursorQuery) {
    const event = await this.events.assertVisible(viewerId, eventId);
    if (!event.hostId) return { items: [], nextCursor: null };
    const rows = await this.prisma.eventReview.findMany({
      where: { hostId: event.hostId, reviewer: this.blocks.visibleTo(viewerId) },
      select: { id: true, rating: true, body: true, reviewerId: true, createdAt: true },
      ...cursorArgs(query),
    });
    const people = await this.summaries.summaries(rows.map((r) => r.reviewerId));
    return toPage(rows, query.limit, (r) => ({
      id: r.id,
      rating: r.rating,
      body: r.body,
      author: people.get(r.reviewerId) ?? null,
      createdAt: r.createdAt.toISOString(),
    }));
  }

  /** The best-rated hosts of my city: by average, then by how many said so. */
  async topHosts(viewerId: string) {
    const { cityId } = await this.prisma.user.findUniqueOrThrow({
      where: { id: viewerId },
      select: { cityId: true },
    });
    if (!cityId) return { items: [] };
    const rows = await this.prisma.eventReview.groupBy({
      by: ['hostId'],
      where: {
        event: { cityId },
        host: { status: 'ACTIVE', ...this.blocks.visibleTo(viewerId) },
      },
      _avg: { rating: true },
      _count: { hostId: true },
      orderBy: [{ _avg: { rating: 'desc' } }, { _count: { hostId: 'desc' } }],
      take: TOP_HOSTS,
    });
    const people = await this.summaries.summaries(rows.map((r) => r.hostId));
    return {
      items: rows.flatMap((r) => {
        const user = people.get(r.hostId);
        return user
          ? [{ user, average: Math.round((r._avg.rating ?? 0) * 10) / 10, count: r._count.hostId }]
          : [];
      }),
    };
  }
}
