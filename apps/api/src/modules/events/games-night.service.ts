import { Injectable, type OnApplicationBootstrap } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { RepeatingJob } from '../../common/jobs/repeating-job.js';
import { nextWeekday, startOfDay, timeZoneOf } from '../../common/utils/time-zone.js';
import type { Env } from '../../config/env.schema.js';
import { CacheService } from '../../infrastructure/cache/cache.service.js';
import { PrismaService } from '../../infrastructure/prisma/prisma.service.js';
import { ObjectStorage } from '../../infrastructure/storage/object-storage.js';
import { hangPicture } from '../../infrastructure/storage/own-picture.js';

const HOUR_MS = 3_600_000;
const EVERY_MS = HOUR_MS;

const THURSDAY = 4;
const FROM_HOUR = 18;
const HOURS = 3;
/** People need time to see it: a city that comes in later than this waits for the next week. */
const NOTICE_MS = 48 * HOUR_MS;
const SEATS = 30;
/** Only for members of the first tier. */
const TIER = 1;
/** With fewer people in a city nobody would come. */
const ENOUGH_PEOPLE = 10;

/** What it is about, as a member would choose it for an event of their own. */
const SKILL = 'board-games';

const COVER_KEY = 'app/games-night-1.jpg';
const COVER_FILE = new URL('./assets/games-night.jpg', import.meta.url);

const DESCRIPTION = `This one is planned by the app and has no host: whoever comes decides together what to play and where to sit down.

It is for Tier ${TIER} members only. It is free, and the first ${SEATS} people who ask have a seat. Once you are in, the event chat opens. Use it to pick a place and to vote on the games.

Meet somewhere public. Be kind to each other and to the people who work there, and report anybody who makes you feel uncomfortable: a moderator looks at it.

Gatherly is not there on the evening itself and cannot answer for what guests do.`;

/**
 * Every city has a free games night once a week, without a host: strangers get a reason to meet even
 * when nobody has planned anything. The next one is put up when the last one is over. An admin can
 * cancel one like any other event; the week after there is a new one.
 */
@Injectable()
export class GamesNightService extends RepeatingJob implements OnApplicationBootstrap {
  protected readonly everyMs = EVERY_MS;

  constructor(
    private readonly config: ConfigService<Env, true>,
    private readonly prisma: PrismaService,
    private readonly cache: CacheService,
    private readonly storage: ObjectStorage,
  ) {
    super();
  }

  protected enabled(): boolean {
    return (
      this.config.get('NODE_ENV', { infer: true }) !== 'test' &&
      this.config.get('GAMES_NIGHT_ENABLED', { infer: true })
    );
  }

  /** Not an hour after every deployment. */
  onApplicationBootstrap(): void {
    if (this.enabled()) void this.run();
  }

  protected async work(now: Date): Promise<number> {
    // One server at a time is enough. Two at once would do no harm: the database keeps one per evening.
    if (!(await this.cache.claim('games-night:plan', EVERY_MS / 1000 - 60))) return 0;
    return this.plan(now);
  }

  /** Puts up the next night in every city that has none ahead. Returns how many that were. */
  async plan(now = new Date(), enoughPeople = ENOUGH_PEOPLE): Promise<number> {
    const cities = await this.prisma.city.findMany({
      where: {
        isActive: true,
        // The Lounge knows how many people a city has without counting them.
        communities: { some: { isLounge: true, memberCount: { gte: enoughPeople } } },
        // A cancelled one counts too: an admin did not want it.
        events: { none: { isHostless: true, endsAt: { gt: now } } },
      },
      select: { id: true, name: true, country: true },
    });
    if (cities.length === 0) return 0;
    await hangPicture(this.storage, COVER_KEY, COVER_FILE);
    const skill = await this.prisma.skill.findUnique({
      where: { slug: SKILL },
      select: { id: true },
    });
    const { count } = await this.prisma.event.createMany({
      data: cities.map((city) => {
        const startsAt = nextNight(now, timeZoneOf(city.country));
        return {
          cityId: city.id,
          isHostless: true,
          title: 'City games night',
          description: DESCRIPTION,
          coverKey: COVER_KEY,
          category: 'GAMES' as const,
          skillId: skill?.id,
          startsAt,
          endsAt: new Date(startsAt.getTime() + HOURS * HOUR_MS),
          areaText: city.name,
          venueText: 'You decide together in the event chat',
          capacity: SEATS,
          minTier: TIER,
          // Nobody hosts it: SeatQueueService answers, in the order people asked.
          requiresApproval: true,
        };
      }),
      skipDuplicates: true,
    });
    return count;
  }
}

/** The first Thursday evening there that is not too soon. */
function nextNight(now: Date, timeZone: string): Date {
  const earliest = new Date(now.getTime() + NOTICE_MS);
  const on = (from: Date) =>
    new Date(
      startOfDay(nextWeekday(from, timeZone, THURSDAY), timeZone).getTime() + FROM_HOUR * HOUR_MS,
    );
  const night = on(earliest);
  // Late on a Thursday, "this Thursday" has begun already.
  return night >= earliest ? night : on(new Date(earliest.getTime() + 24 * HOUR_MS));
}
