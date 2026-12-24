import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { RepeatingJob } from '../../common/jobs/repeating-job.js';
import { timeZoneOf } from '../../common/utils/time-zone.js';
import type { Env } from '../../config/env.schema.js';
import type { Prisma } from '../../generated/prisma/client.js';
import { Mailer } from '../../infrastructure/mail/mailer.js';
import { PrismaService } from '../../infrastructure/prisma/prisma.service.js';
import { upcomingEventsEmail } from './events.emails.js';

const DAY_MS = 86_400_000;
const EVERY_MS = 10 * DAY_MS;
const CHECK_EVERY_MS = 3_600_000;
const BATCH = 200;
const MAX_PER_RUN = 5000;
const IN_EMAIL = 5;
/** More than one email needs, so that filtering by person still leaves enough. */
const PER_CITY = 30;
const AT_ONCE = 5;

const readerSelect = {
  id: true,
  email: true,
  displayName: true,
  language: true,
  gender: true,
  tier: true,
  cityId: true,
} satisfies Prisma.UserSelect;
type Reader = Prisma.UserGetPayload<{ select: typeof readerSelect }>;

/**
 * "Events in your city, every 10 days." Checked hourly; who is due lives in the database, so restarts
 * and several servers never send twice and never lose a turn.
 */
@Injectable()
export class EventDigestService extends RepeatingJob {
  protected readonly everyMs = CHECK_EVERY_MS;

  constructor(
    private readonly config: ConfigService<Env, true>,
    private readonly prisma: PrismaService,
    private readonly mailer: Mailer,
  ) {
    super();
  }

  protected enabled(): boolean {
    return (
      this.config.get('NODE_ENV', { infer: true }) !== 'test' &&
      this.config.get('EMAIL_DIGEST_ENABLED', { infer: true })
    );
  }

  /** Writes to everyone who is due, and says how many emails that were. */
  protected async work(now: Date): Promise<number> {
    const cutoff = new Date(now.getTime() - EVERY_MS);
    const due: Prisma.UserWhereInput = {
      status: 'ACTIVE',
      emailVerifiedAt: { not: null },
      cityId: { not: null },
      // No settings row yet means every switch is on.
      NOT: { settings: { emailUpcomingEvents: false } },
      OR: [{ eventDigestAt: { lt: cutoff } }, { eventDigestAt: null, createdAt: { lt: cutoff } }],
    };
    const cities = new Map<string, ReturnType<EventDigestService['newsOf']>>();
    let sent = 0;
    for (let taken = 0; taken < MAX_PER_RUN && !this.stopping;) {
      const next = await this.prisma.user.findMany({
        where: due,
        select: { id: true },
        take: BATCH,
      });
      if (next.length === 0) break;
      // Marked before sending: whoever marks a person is the only one who writes to them.
      const claimed = await this.prisma.user.updateManyAndReturn({
        where: { AND: [due, { id: { in: next.map((u) => u.id) } }] },
        data: { eventDigestAt: now },
        select: readerSelect,
      });
      if (claimed.length === 0) break;
      taken += claimed.length;

      const blocked = await this.blockedPairs(claimed.map((u) => u.id));
      for (let i = 0; i < claimed.length; i += AT_ONCE) {
        const results = await Promise.all(
          claimed.slice(i, i + AT_ONCE).map(async (reader) => {
            const cityId = reader.cityId!;
            if (!cities.has(cityId)) cities.set(cityId, this.newsOf(cityId, now));
            return this.write(reader, await cities.get(cityId)!, blocked);
          }),
        );
        sent += results.filter(Boolean).length;
      }
    }
    return sent;
  }

  private async blockedPairs(ids: string[]): Promise<Set<string>> {
    const blocks = await this.prisma.block.findMany({
      where: { OR: [{ blockerId: { in: ids } }, { blockedId: { in: ids } }] },
      select: { blockerId: true, blockedId: true },
    });
    return new Set(
      blocks.flatMap((b) => [`${b.blockerId}:${b.blockedId}`, `${b.blockedId}:${b.blockerId}`]),
    );
  }

  private async newsOf(cityId: string, now: Date) {
    const [city, events] = await Promise.all([
      this.prisma.city.findUniqueOrThrow({
        where: { id: cityId },
        select: { name: true, nameAr: true, country: true },
      }),
      this.prisma.event.findMany({
        where: {
          cityId,
          status: 'PUBLISHED',
          startsAt: { gt: now },
          OR: [{ hostId: null }, { host: { status: 'ACTIVE' } }],
        },
        orderBy: [{ startsAt: 'asc' }, { id: 'asc' }],
        take: PER_CITY,
        select: {
          title: true,
          areaText: true,
          startsAt: true,
          audience: true,
          hostId: true,
          minTier: true,
        },
      }),
    ]);
    return { city, events };
  }

  private async write(
    reader: Reader,
    news: Awaited<ReturnType<EventDigestService['newsOf']>>,
    blocked: Set<string>,
  ): Promise<boolean> {
    const open = { EVERYONE: true, MEN_ONLY: 'MALE', WOMEN_ONLY: 'FEMALE' } as const;
    const events = news.events
      .filter((e) => open[e.audience] === true || open[e.audience] === reader.gender)
      .filter((e) => e.minTier === null || reader.tier <= e.minTier)
      .filter((e) => e.hostId !== reader.id && !blocked.has(`${reader.id}:${e.hostId}`))
      .slice(0, IN_EMAIL);
    if (events.length === 0) return false;
    try {
      await this.mailer.send({
        to: reader.email,
        ...upcomingEventsEmail(reader.language, {
          name: reader.displayName,
          city: news.city,
          events,
          timeZone: timeZoneOf(news.city.country),
        }),
      });
      return true;
    } catch (error) {
      // One refused address must not hold up everyone else; this person hears from us next time.
      this.logger.warn(`Event digest not sent to ${reader.id}: ${String(error)}`);
      return false;
    }
  }
}
