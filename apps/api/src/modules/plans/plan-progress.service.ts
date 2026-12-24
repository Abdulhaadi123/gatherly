import { Injectable, Logger } from '@nestjs/common';
import { lastMonday, startOfDay, timeZoneOf } from '../../common/utils/time-zone.js';
import { uuidAt } from '../../common/utils/uuid-time.js';
import { PrismaService } from '../../infrastructure/prisma/prisma.service.js';
import { BadgesService } from '../badges/badges.service.js';
import { NotificationsService } from '../notifications/notifications.service.js';
import { PLANS_FOR_BADGE, type PlanProgress } from './plans.schemas.js';

/** "Start a conversation on three plans this week": how far somebody is, and the badge at the end. */
@Injectable()
export class PlanProgressService {
  private readonly logger = new Logger(PlanProgressService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly badges: BadgesService,
    private readonly notifications: NotificationsService,
  ) {}

  async mine(userId: string): Promise<PlanProgress> {
    const week = await this.weekOf(userId);
    const [started, earned] = await Promise.all([
      this.started(userId, week.from),
      this.badges.has(userId, 'SOCIAL_STARTER'),
    ]);
    return {
      weekStart: week.monday.toISOString().slice(0, 10),
      started: Math.min(started, PLANS_FOR_BADGE),
      goal: PLANS_FOR_BADGE,
      earned,
    };
  }

  /** Call after somebody asked to join a plan or wrote under one. A badge never fails what they did. */
  async countSafely(userId: string): Promise<void> {
    await this.count(userId).catch((error: unknown) =>
      this.logger.warn(`Could not count the plans of ${userId}: ${String(error)}`),
    );
  }

  private async count(userId: string): Promise<void> {
    if (await this.badges.has(userId, 'SOCIAL_STARTER')) return;
    const { from } = await this.weekOf(userId);
    if ((await this.started(userId, from)) < PLANS_FOR_BADGE) return;
    // Two requests at the same moment both get here; only one of them gives the badge.
    if (await this.badges.give(userId, 'SOCIAL_STARTER'))
      await this.notifications.notifySafely(userId, {
        type: 'badge_social_starter',
        data: { route: '/profile' },
      });
  }

  /**
   * Other people's plans this person asked to join or wrote under since `from`. Saying yes to a tag
   * is an answer, not a start. Both halves read one person's own rows, by index.
   */
  private async started(userId: string, from: Date): Promise<number> {
    const [row] = await this.prisma.$queryRaw<[{ count: number }]>`
      SELECT count(DISTINCT s."planId")::int AS "count" FROM (
        SELECT p."planId" FROM "plan_participants" p
        WHERE p."userId" = ${userId}::uuid AND p."createdAt" >= ${from}
          AND NOT EXISTS (SELECT 1 FROM "plan_tagged_friends" t
                          WHERE t."planId" = p."planId" AND t."userId" = p."userId")
        UNION ALL
        SELECT c."planId" FROM "comments" c JOIN "plans" l ON l."id" = c."planId"
        WHERE c."authorId" = ${userId}::uuid AND c."id" >= ${uuidAt(from)}::uuid
          AND c."parentId" IS NULL AND c."deletedAt" IS NULL AND l."authorId" <> c."authorId"
      ) s`;
    return row.count;
  }

  /** The week by the clock of their city. */
  private async weekOf(userId: string): Promise<{ monday: Date; from: Date }> {
    const user = await this.prisma.user.findUniqueOrThrow({
      where: { id: userId },
      select: { city: { select: { country: true } } },
    });
    const timeZone = timeZoneOf(user.city?.country ?? '');
    const monday = lastMonday(new Date(), timeZone);
    return { monday, from: startOfDay(monday, timeZone) };
  }
}
