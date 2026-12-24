import { Injectable } from '@nestjs/common';
import { z } from 'zod';
import { uuidAt } from '../../common/utils/uuid-time.js';
import { Prisma } from '../../generated/prisma/client.js';
import { CacheService } from '../../infrastructure/cache/cache.service.js';
import { PrismaService } from '../../infrastructure/prisma/prisma.service.js';

const DAY_MS = 86_400_000;
const DAYS = 30;
const KEPT_S = 600;
const CACHE_KEY = 'admin:metrics';

const count = z.number().int();
export const metricsSchema = z.object({
  /** When these numbers were counted; they are kept for ten minutes. */
  countedAt: z.iso.datetime(),
  members: count,
  activeToday: count,
  activeWeek: count,
  activeMonth: count,
  /** Oldest first, one entry per day (UTC), without gaps. */
  days: z.array(
    z.object({ day: z.iso.date(), signUps: count, posts: count, plans: count, seats: count }),
  ),
  cities: z.array(z.object({ name: z.string(), members: count })),
});
export type Metrics = z.infer<typeof metricsSchema>;

type Daily = { day: string; total: number }[];

/** The numbers on the first page of the admin panel. */
@Injectable()
export class AdminMetricsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly cache: CacheService,
  ) {}

  async overview(): Promise<Metrics> {
    const kept = await this.cache.getJson<Metrics>(CACHE_KEY);
    if (kept) return kept;
    const now = new Date();
    const today = Math.floor(now.getTime() / DAY_MS) * DAY_MS;
    const from = new Date(today - (DAYS - 1) * DAY_MS);
    const since = (days: number) => new Date(now.getTime() - days * DAY_MS);
    const [activity, signUps, posts, plans, seats, cities] = await Promise.all([
      this.prisma.$queryRaw<Omit<Metrics, 'countedAt' | 'days' | 'cities'>[]>`
        SELECT count(*)::int AS "members",
          count(*) FILTER (WHERE "lastActiveAt" > ${since(1)})::int AS "activeToday",
          count(*) FILTER (WHERE "lastActiveAt" > ${since(7)})::int AS "activeWeek",
          count(*) FILTER (WHERE "lastActiveAt" > ${since(30)})::int AS "activeMonth"
        FROM "users" WHERE "status" = 'ACTIVE'`,
      this.perDay('users', from),
      this.perDay('posts', from),
      this.perDay('plans', from),
      this.prisma.$queryRaw<Daily>`
        SELECT to_char("confirmedAt" AT TIME ZONE 'UTC', 'YYYY-MM-DD') AS "day",
               count(*)::int AS "total"
        FROM "registrations" WHERE "confirmedAt" >= ${from} GROUP BY 1`,
      this.prisma.$queryRaw<Metrics['cities']>`
        SELECT c."name", count(*)::int AS "members"
        FROM "users" u JOIN "cities" c ON c."id" = u."cityId"
        WHERE u."status" = 'ACTIVE' GROUP BY c."name" ORDER BY 2 DESC, 1 LIMIT 20`,
    ]);
    const on = (rows: Daily) => new Map(rows.map((r) => [r.day, r.total]));
    const series = {
      signUps: on(signUps),
      posts: on(posts),
      plans: on(plans),
      seats: on(seats),
    };
    const metrics: Metrics = {
      countedAt: now.toISOString(),
      ...activity[0]!,
      days: Array.from({ length: DAYS }, (_, i) => {
        const day = new Date(from.getTime() + i * DAY_MS).toISOString().slice(0, 10);
        return {
          day,
          signUps: series.signUps.get(day) ?? 0,
          posts: series.posts.get(day) ?? 0,
          plans: series.plans.get(day) ?? 0,
          seats: series.seats.get(day) ?? 0,
        };
      }),
      cities,
    };
    await this.cache.setJson(CACHE_KEY, metrics, KEPT_S);
    return metrics;
  }

  /** New rows per day. Ids carry their time, so only the rows of these days are read. */
  private perDay(table: 'users' | 'posts' | 'plans', from: Date): Promise<Daily> {
    return this.prisma.$queryRaw<Daily>`
      SELECT to_char("createdAt" AT TIME ZONE 'UTC', 'YYYY-MM-DD') AS "day",
             count(*)::int AS "total"
      FROM ${Prisma.raw(`"${table}"`)} WHERE "id" >= ${uuidAt(from)}::uuid GROUP BY 1`;
  }
}
