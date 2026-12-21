import { Injectable, NotFoundException } from '@nestjs/common';
import { type CursorQuery, cursorArgs, toPage } from '../../common/pagination/pagination.js';
import type { SavedTarget } from '../../generated/prisma/enums.js';
import { PrismaService } from '../../infrastructure/prisma/prisma.service.js';
import { CirclesService } from '../circles/circles.service.js';
import { UserSummaryService } from '../directory/user-summary.service.js';
import { EventsService } from '../events/events.service.js';
import { BlocksService } from '../friends/blocks.service.js';
import { PlansService } from '../plans/plans.service.js';
import type { SavedKind } from './saved.schemas.js';

const TARGET: Record<SavedKind, SavedTarget> = {
  circle: 'COMMUNITY',
  plan: 'PLAN',
  person: 'USER',
  event: 'EVENT',
};

/**
 * The person's bookmarks. A bookmark is only a pointer: whether the thing may still be shown is
 * decided when the list is read, by the feature that owns it.
 */
@Injectable()
export class SavedService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly circles: CirclesService,
    private readonly plans: PlansService,
    private readonly events: EventsService,
    private readonly summaries: UserSummaryService,
    private readonly blocks: BlocksService,
  ) {}

  async isSaved(userId: string, kind: SavedKind, targetId: string): Promise<{ saved: boolean }> {
    const count = await this.prisma.savedItem.count({
      where: { userId, targetType: TARGET[kind], targetId },
    });
    return { saved: count > 0 };
  }

  /** Idempotent. Only something the person can see right now can be saved. */
  async save(userId: string, kind: SavedKind, targetId: string): Promise<{ saved: boolean }> {
    await this.assertVisible(userId, kind, targetId);
    await this.prisma.savedItem.createMany({
      data: [{ userId, targetType: TARGET[kind], targetId }],
      skipDuplicates: true,
    });
    return { saved: true };
  }

  async unsave(userId: string, kind: SavedKind, targetId: string): Promise<{ saved: boolean }> {
    await this.prisma.savedItem.deleteMany({
      where: { userId, targetType: TARGET[kind], targetId },
    });
    return { saved: false };
  }

  /** Every bookmark of the person, whether or not its thing can still be shown. */
  async summary(userId: string): Promise<{ total: number }> {
    return { total: await this.prisma.savedItem.count({ where: { userId } }) };
  }

  async savedCircles(userId: string, query: CursorQuery) {
    const page = await this.page(userId, 'circle', query);
    return { ...page, items: await this.circles.cardsByIds(userId, page.items) };
  }

  async savedPlans(userId: string, query: CursorQuery) {
    const page = await this.page(userId, 'plan', query);
    return { ...page, items: await this.plans.visibleByIds(userId, page.items) };
  }

  async savedEvents(userId: string, query: CursorQuery) {
    const page = await this.page(userId, 'event', query);
    return { ...page, items: await this.events.visibleByIds(userId, page.items) };
  }

  async savedPeople(userId: string, query: CursorQuery) {
    const page = await this.page(userId, 'person', query);
    const visible = await this.visiblePeople(userId, page.items);
    const people = await this.summaries.summaries(visible);
    return {
      ...page,
      items: page.items.flatMap((id) => {
        const person = people.get(id);
        return person ? [person] : [];
      }),
    };
  }

  /** The saved ids of one kind, newest bookmark first. */
  private async page(userId: string, kind: SavedKind, query: CursorQuery) {
    const rows = await this.prisma.savedItem.findMany({
      where: { userId, targetType: TARGET[kind] },
      select: { id: true, targetId: true },
      ...cursorArgs(query),
    });
    return toPage(rows, query.limit, (row) => row.targetId);
  }

  private async visiblePeople(viewerId: string, ids: string[]): Promise<string[]> {
    if (ids.length === 0) return [];
    const rows = await this.prisma.user.findMany({
      where: { id: { in: ids }, status: 'ACTIVE', ...this.blocks.visibleTo(viewerId) },
      select: { id: true },
    });
    return rows.map((r) => r.id);
  }

  private async assertVisible(userId: string, kind: SavedKind, targetId: string): Promise<void> {
    if (kind === 'circle') {
      await this.circles.detail(userId, targetId);
    } else if (kind === 'plan') {
      await this.plans.assertVisible(userId, targetId);
    } else if (kind === 'event') {
      await this.events.assertVisible(userId, targetId);
    } else if ((await this.visiblePeople(userId, [targetId])).length === 0 || targetId === userId) {
      throw new NotFoundException({ code: 'user_not_found', message: 'User not found.' });
    }
  }
}
