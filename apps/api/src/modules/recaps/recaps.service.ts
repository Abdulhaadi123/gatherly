import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { RepeatingJob } from '../../common/jobs/repeating-job.js';
import { isUniqueViolation } from '../../common/prisma/errors.js';
import { lastMonday, startOfDay, timeZoneOf, wallClock } from '../../common/utils/time-zone.js';
import type { Env } from '../../config/env.schema.js';
import type { Prisma } from '../../generated/prisma/client.js';
import { CacheService } from '../../infrastructure/cache/cache.service.js';
import { PrismaService } from '../../infrastructure/prisma/prisma.service.js';
import { UserSummaryService } from '../directory/user-summary.service.js';
import { BlocksService } from '../friends/blocks.service.js';
import { measureCity, type RecapPayload, worthTelling } from './recap-numbers.js';
import type { Recap } from './recaps.schemas.js';

const DAY_MS = 86_400_000;
const WEEK_MS = 7 * DAY_MS;
/** Not before nine in the morning. */
const HOUR_OF_DAY = 9;
const NAMED = 3;
/** My own numbers never change once the week is over. */
const MINE_TTL_S = 3600;

const isoDay = (day: Date) => day.toISOString().slice(0, 10);

/**
 * "Your week in Multan", every Monday. The city's part is worked out once a week; my own part when I
 * open it, so nothing is computed for people who never look.
 */
@Injectable()
export class RecapsService extends RepeatingJob {
  protected readonly everyMs = 3_600_000;

  constructor(
    private readonly config: ConfigService<Env, true>,
    private readonly prisma: PrismaService,
    private readonly cache: CacheService,
    private readonly summaries: UserSummaryService,
    private readonly blocks: BlocksService,
  ) {
    super();
  }

  protected enabled(): boolean {
    return this.config.get('NODE_ENV', { infer: true }) !== 'test';
  }

  /** Makes the recaps that are due and has them announced. Returns how many were made. */
  protected async work(now: Date): Promise<number> {
    const cities = await this.prisma.city.findMany({
      where: { isActive: true },
      select: { id: true, name: true, country: true },
    });
    let made = 0;
    for (const city of cities) {
      if (this.stopping) break;
      const timeZone = timeZoneOf(city.country);
      const monday = lastMonday(now, timeZone);
      const clock = wallClock(now, timeZone);
      if (clock.getTime() < monday.getTime() + HOUR_OF_DAY * 3_600_000) continue;
      const weekStart = new Date(monday.getTime() - WEEK_MS);
      const done = await this.prisma.cityRecap.count({ where: { cityId: city.id, weekStart } });
      if (done > 0) continue;
      const payload = await measureCity(this.prisma, city.id, {
        from: startOfDay(weekStart, timeZone),
        to: startOfDay(monday, timeZone),
      });
      if (await this.keep(city, weekStart, payload, now)) made += 1;
    }
    return made;
  }

  async latest(viewerId: string): Promise<Recap | null> {
    const viewer = await this.prisma.user.findUniqueOrThrow({
      where: { id: viewerId },
      select: { cityId: true },
    });
    if (!viewer.cityId) return null;
    const row = await this.prisma.cityRecap.findFirst({
      where: { cityId: viewer.cityId },
      orderBy: { weekStart: 'desc' },
      select: { weekStart: true, payload: true, city: { select: { name: true, country: true } } },
    });
    if (!row) return null;
    const payload = row.payload as unknown as RecapPayload;
    const timeZone = timeZoneOf(row.city.country);
    const [mine, people] = await Promise.all([
      this.mine(viewerId, isoDay(row.weekStart), {
        from: startOfDay(row.weekStart, timeZone),
        to: startOfDay(new Date(row.weekStart.getTime() + WEEK_MS), timeZone),
      }),
      this.nameable(viewerId, [
        ...payload.mostActive,
        ...payload.champions.map((champion) => champion.userId),
      ]),
    ]);
    const closest = mine.closest
      ? (await this.summaries.summaries([mine.closest.userId])).get(mine.closest.userId)
      : undefined;
    return {
      city: row.city.name,
      weekStart: isoDay(row.weekStart),
      weekEnd: isoDay(new Date(row.weekStart.getTime() + WEEK_MS - DAY_MS)),
      numbers: payload.numbers,
      mostActive: payload.mostActive.flatMap((id) => people.get(id) ?? []).slice(0, NAMED),
      champions: payload.champions.flatMap(({ type, wins, userId }) => {
        const user = people.get(userId);
        return user ? [{ type, wins, user }] : [];
      }),
      mine: {
        ...mine,
        closest: closest ? { user: closest, messages: mine.closest!.messages } : null,
      },
    };
  }

  // ── Internals ───────────────────────────────────────────────────────────────────

  /** One server wins; the recap and its announcement are written together. */
  private async keep(
    city: { id: string; name: string },
    weekStart: Date,
    payload: RecapPayload,
    now: Date,
  ): Promise<boolean> {
    try {
      await this.prisma.$transaction(async (tx) => {
        await tx.cityRecap.create({
          data: {
            cityId: city.id,
            weekStart,
            payload: payload as unknown as Prisma.InputJsonValue,
          },
          select: { id: true },
        });
        if (worthTelling(payload))
          await tx.campaign.create({
            data: {
              type: 'weekly_recap',
              name: `Weekly recap: ${city.name}, ${isoDay(weekStart)}`,
              route: '/recap',
              cityId: city.id,
              scheduledFor: now,
            },
            select: { id: true },
          });
      });
      return true;
    } catch (error) {
      if (isUniqueViolation(error)) return false;
      throw error;
    }
  }

  /** Of these people, the ones who still let themselves be named and whom this reader may see. */
  private async nameable(viewerId: string, ids: string[]) {
    const allowed = await this.prisma.user.findMany({
      where: {
        id: { in: [...new Set(ids)] },
        status: 'ACTIVE',
        NOT: { settings: { weeklyRecap: false } },
        ...this.blocks.visibleTo(viewerId),
      },
      select: { id: true },
    });
    return this.summaries.summaries(allowed.map((u) => u.id));
  }

  private async mine(userId: string, week: string, { from, to }: { from: Date; to: Date }) {
    interface Mine {
      events: number;
      connections: number;
      gamesWon: number;
      messages: number;
      closest: { userId: string; messages: number } | null;
    }
    const key = `recap:${userId}:${week}`;
    const known = await this.cache.getJson<Mine>(key);
    if (known) return known;

    const within = { gte: from, lt: to };
    const [events, connections, gamesWon, chats] = await Promise.all([
      this.prisma.registration.count({
        where: {
          userId,
          status: { in: ['CONFIRMED', 'ATTENDED'] },
          event: { status: 'PUBLISHED', startsAt: within },
        },
      }),
      this.prisma.connection.count({
        where: {
          status: 'ACCEPTED',
          respondedAt: within,
          OR: [{ requesterId: userId }, { addresseeId: userId }],
        },
      }),
      this.prisma.gamePlayer.count({
        where: { userId, result: 'WIN', session: { status: 'FINISHED', endedAt: within } },
      }),
      // Both sides of the talk count for "closest", only mine for how much I wrote.
      this.prisma.$queryRaw<{ userId: string | null; total: number; mine: number }[]>`
        SELECT other."userId", m.total, m.mine
        FROM "conversation_members" me
        JOIN "conversations" c ON c."id" = me."conversationId"
        CROSS JOIN LATERAL (
          SELECT count(*)::int AS total,
                 count(*) FILTER (WHERE msg."senderId" = ${userId}::uuid)::int AS mine
          FROM "messages" msg
          WHERE msg."conversationId" = c."id" AND msg."kind" <> 'SYSTEM'
            AND msg."createdAt" >= ${from} AND msg."createdAt" < ${to}
        ) m
        LEFT JOIN "conversation_members" other
          ON c."type" = 'DIRECT' AND other."conversationId" = c."id"
          AND other."userId" <> ${userId}::uuid
        WHERE me."userId" = ${userId}::uuid AND c."lastMessageAt" >= ${from} AND m.mine > 0`,
    ]);
    const partner = chats
      .filter((chat) => chat.userId !== null)
      .sort((a, b) => b.total - a.total)[0];
    const mine: Mine = {
      events,
      connections,
      gamesWon,
      messages: chats.reduce((sum, chat) => sum + chat.mine, 0),
      closest: partner ? { userId: partner.userId!, messages: partner.total } : null,
    };
    await this.cache.setJson(key, mine, MINE_TTL_S);
    return mine;
  }
}
