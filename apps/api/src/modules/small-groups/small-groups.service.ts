import { randomInt } from 'node:crypto';
import { setTimeout as sleep } from 'node:timers/promises';
import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { RepeatingJob } from '../../common/jobs/repeating-job.js';
import { timeZoneOf, wallClock } from '../../common/utils/time-zone.js';
import type { Env } from '../../config/env.schema.js';
import { CacheService } from '../../infrastructure/cache/cache.service.js';
import { PrismaService } from '../../infrastructure/prisma/prisma.service.js';
import { ConversationsService } from '../chat/conversations.service.js';
import { type Candidate, makeGroups } from './make-groups.js';

const DAY_MS = 86_400_000;
/** Nobody is put in a new group more often than this. */
const REST_MS = 14 * DAY_MS;
/** Thursday evening: in time to agree on something for the weekend. */
const WEEKDAY = 4;
const HOUR_FROM = 17;
/** Read at once. A big city takes several rounds: whoever got a group rests, so each round is new people. */
const PER_ROUND = 700;
const MAX_ROUNDS = 20;
/** Each of them hears about it. Told all at once, a big city would open the app in the same minute. */
const PAUSE_PER_GROUP_MS = 50;
/** Something to start with; the app has the words in the reader's language. */
const IDEAS = ['coffee', 'walk', 'games', 'food', 'sport', 'study'] as const;

/**
 * "Small-group activities": people who switched it on are now and then put in a chat with about
 * seven others of their age in their city, with an idea for something to do. Anyone can leave.
 */
@Injectable()
export class SmallGroupsService extends RepeatingJob {
  protected readonly everyMs = 3_600_000;

  constructor(
    private readonly config: ConfigService<Env, true>,
    private readonly prisma: PrismaService,
    private readonly cache: CacheService,
    private readonly conversations: ConversationsService,
  ) {
    super();
  }

  protected enabled(): boolean {
    return this.config.get('NODE_ENV', { infer: true }) !== 'test';
  }

  protected async work(now: Date): Promise<number> {
    const cities = await this.prisma.city.findMany({
      where: { isActive: true },
      select: { id: true, name: true, country: true },
    });
    let made = 0;
    for (const city of cities) {
      if (this.stopping) break;
      const clock = wallClock(now, timeZoneOf(city.country));
      if (clock.getUTCDay() !== WEEKDAY || clock.getUTCHours() < HOUR_FROM) continue;
      // One server per city per week; if it dies half way, the rest wait a week.
      const week = clock.toISOString().slice(0, 10);
      if (!(await this.cache.claim(`small-groups:${city.id}:${week}`, 7 * 86_400))) continue;
      for (let round = 0; round < MAX_ROUNDS && !this.stopping; round += 1) {
        const count = await this.groupUp(city, now);
        made += count;
        if (count === 0) break;
        await sleep(count * PAUSE_PER_GROUP_MS);
      }
    }
    return made;
  }

  /** Makes groups of those in this city who have waited longest. Returns how many. */
  async groupUp(city: { id: string; name: string }, now: Date): Promise<number> {
    const rows = await this.prisma.user.findMany({
      where: {
        cityId: city.id,
        status: 'ACTIVE',
        dateOfBirth: { not: null },
        OR: [{ mutedUntil: null }, { mutedUntil: { lt: now } }],
        settings: {
          smallGroupActivities: true,
          OR: [{ smallGroupAt: null }, { smallGroupAt: { lt: new Date(now.getTime() - REST_MS) } }],
        },
      },
      // Who has waited longest goes first when there are more than fit in one evening.
      orderBy: { settings: { smallGroupAt: { sort: 'asc', nulls: 'first' } } },
      take: PER_ROUND,
      select: { id: true, dateOfBirth: true, tier: true },
    });
    const ids = rows.map((r) => r.id);
    const blocks = await this.prisma.block.findMany({
      where: { blockerId: { in: ids }, blockedId: { in: ids } },
      select: { blockerId: true, blockedId: true },
    });
    const apart = blocks.map((b): [string, string] => [b.blockerId, b.blockedId]);
    let made = 0;
    // As everywhere in the app, tiers do not mix in a group.
    for (const tier of new Set(rows.map((r) => r.tier))) {
      const people: Candidate[] = rows
        .filter((r) => r.tier === tier)
        .map((r) => ({ id: r.id, bornAt: r.dateOfBirth!.getTime() }));
      for (const group of makeGroups(people, apart)) {
        if (this.stopping) return made;
        const idea = IDEAS[randomInt(IDEAS.length)]!;
        await this.conversations.startSmallGroup(
          group,
          `${city.name} · ${group.length}`,
          idea,
          now,
        );
        made += 1;
      }
    }
    return made;
  }
}
