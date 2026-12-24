import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { CursorQuery } from '../../common/pagination/pagination.js';
import { cursorArgs, toPage } from '../../common/pagination/pagination.js';
import { CacheService } from '../../infrastructure/cache/cache.service.js';
import { PrismaService } from '../../infrastructure/prisma/prisma.service.js';
import { UserSummaryService } from '../directory/user-summary.service.js';
import { BlocksService } from '../friends/blocks.service.js';
import { ReportsService } from '../friends/reports.service.js';
import { EventsService } from './events.service.js';
import { lockHost, refreshHostRating } from './host-rating.js';

const TOP_HOSTS = 10;
/** More than are shown, so that leaving out blocked and paused people still fills the row. */
const TOP_HOSTS_KEPT = 40;
const TOP_HOSTS_SECONDS = 600;
const topHostsKey = (cityId: string) => `top-hosts:${cityId}`;

interface TopHost {
  id: string;
  average: number;
  count: number;
}

/** Ratings of hosts by the people who were there. */
@Injectable()
export class ReviewsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly events: EventsService,
    private readonly summaries: UserSummaryService,
    private readonly blocks: BlocksService,
    private readonly reports: ReportsService,
    private readonly cache: CacheService,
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
    const hostId = event.hostId;
    const { cityId } = await this.prisma.$transaction(async (tx) => {
      await lockHost(tx, hostId);
      const added = await tx.eventReview.createMany({
        data: [{ eventId, reviewerId: userId, hostId, rating, body: body || null }],
        skipDuplicates: true,
      });
      if (added.count === 0)
        throw new ConflictException({
          code: 'already_reviewed',
          message: 'You already rated this.',
        });
      await refreshHostRating(tx, hostId);
      return tx.event.findUniqueOrThrow({ where: { id: eventId }, select: { cityId: true } });
    });
    await this.cache.del(topHostsKey(cityId));
  }

  /** What the people who came said about this event. */
  async ofEvent(viewerId: string, eventId: string, query: CursorQuery) {
    await this.events.assertVisible(viewerId, eventId);
    const rows = await this.prisma.eventReview.findMany({
      where: { eventId, reviewer: { status: 'ACTIVE', ...this.blocks.visibleTo(viewerId) } },
      select: { id: true, rating: true, body: true, reviewerId: true, createdAt: true },
      ...cursorArgs(query),
    });
    const people = await this.summaries.summaries(rows.map((r) => r.reviewerId));
    return toPage(rows, query.limit, (r) => ({
      id: r.id,
      rating: r.rating,
      body: r.body,
      author: people.get(r.reviewerId) ?? null,
      isMine: r.reviewerId === viewerId,
      createdAt: r.createdAt.toISOString(),
    }));
  }

  async report(
    userId: string,
    eventId: string,
    reviewId: string,
    reason: string,
    details?: string,
  ): Promise<void> {
    await this.events.assertVisible(userId, eventId);
    const review = await this.prisma.eventReview.findFirst({
      where: { id: reviewId, eventId, reviewer: this.blocks.visibleTo(userId) },
      select: { reviewerId: true },
    });
    if (!review)
      throw new NotFoundException({
        code: 'review_not_found',
        message: 'This review is no longer here.',
      });
    if (review.reviewerId === userId)
      throw new BadRequestException({
        code: 'cannot_report_self',
        message: 'You cannot report your own review.',
      });
    await this.reports.file(userId, 'REVIEW', reviewId, reason, details);
  }

  /** The best-rated hosts of my city: by average, then by how many said so. */
  async topHosts(viewerId: string) {
    const { cityId } = await this.prisma.user.findUniqueOrThrow({
      where: { id: viewerId },
      select: { cityId: true },
    });
    if (!cityId) return { items: [] };
    const best = await this.bestOf(cityId);
    const visible = await this.prisma.user.findMany({
      where: {
        id: { in: best.map((h) => h.id) },
        status: 'ACTIVE',
        ...this.blocks.visibleTo(viewerId),
      },
      select: { id: true },
    });
    const shown = new Set(visible.map((u) => u.id));
    const top = best.filter((h) => shown.has(h.id)).slice(0, TOP_HOSTS);
    const people = await this.summaries.summaries(top.map((h) => h.id));
    return {
      items: top.flatMap(({ id, average, count }) => {
        const user = people.get(id);
        return user ? [{ user, average, count }] : [];
      }),
    };
  }

  /** Adds up every review of a city, so it is shared by everyone there and redone when one is written. */
  private bestOf(cityId: string): Promise<TopHost[]> {
    return this.cache.remember(topHostsKey(cityId), TOP_HOSTS_SECONDS, () => this.addUp(cityId));
  }

  private async addUp(cityId: string): Promise<TopHost[]> {
    const rows = await this.prisma.eventReview.groupBy({
      by: ['hostId'],
      where: { event: { cityId }, host: { status: 'ACTIVE' } },
      _avg: { rating: true },
      _count: { hostId: true },
      orderBy: [{ _avg: { rating: 'desc' } }, { _count: { hostId: 'desc' } }],
      take: TOP_HOSTS_KEPT,
    });
    return rows.map((r) => ({
      id: r.hostId,
      average: Math.round((r._avg.rating ?? 0) * 10) / 10,
      count: r._count.hostId,
    }));
  }
}
