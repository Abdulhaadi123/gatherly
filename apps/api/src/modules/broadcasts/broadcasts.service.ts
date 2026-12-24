import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { RepeatingJob } from '../../common/jobs/repeating-job.js';
import { uuidAt } from '../../common/utils/uuid-time.js';
import type { Env } from '../../config/env.schema.js';
import { CacheService } from '../../infrastructure/cache/cache.service.js';
import { PrismaService } from '../../infrastructure/prisma/prisma.service.js';
import { NotificationsService } from '../notifications/notifications.service.js';
import type { NotifyInput } from '../notifications/notifications.schemas.js';

/** People per transaction. Several servers may take turns on the same campaign. */
const BATCH = 1000;
/**
 * Of all campaigns and all servers together. A whole country opening the app in the same minute is a
 * rush we would make ourselves; spread out, a hundred thousand people hear within ten minutes.
 */
const BATCHES_PER_MINUTE = 10;

interface Due {
  id: string;
  type: string;
  title: string | null;
  body: string | null;
  route: string | null;
  cityId: string | null;
  cursor: string | null;
  scheduledFor: Date;
}

/**
 * Sends the campaigns whose time has come. A batch of people, their notifications and how far we
 * got are one transaction, so a crash or a second server never leaves anybody out or tells them
 * twice. Phones are told after each batch, before the next one is loaded.
 */
@Injectable()
export class BroadcastsService extends RepeatingJob {
  protected readonly everyMs = 60_000;

  constructor(
    private readonly config: ConfigService<Env, true>,
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationsService,
    private readonly cache: CacheService,
  ) {
    super();
  }

  protected enabled(): boolean {
    return this.config.get('NODE_ENV', { infer: true }) !== 'test';
  }

  protected async work(now: Date): Promise<number> {
    const minute = `broadcasts:${Math.floor(now.getTime() / 60_000)}`;
    let sent = 0;
    // Counts its own turns too, for when Redis cannot say what the others did.
    for (let turn = 1; turn <= BATCHES_PER_MINUTE && !this.stopping; turn += 1) {
      const turns = await this.cache.increment(minute, 120);
      if (turns !== null && turns > BATCHES_PER_MINUTE) break;
      const batch = await this.nextBatch(now);
      if (!batch) break;
      sent += batch.userIds.length;
      await this.notifications.pushNow(batch.userIds, batch.input);
    }
    return sent;
  }

  private nextBatch(now: Date): Promise<{ userIds: string[]; input: NotifyInput } | null> {
    return this.prisma.$transaction(async (tx) => {
      const [due] = await tx.$queryRaw<Due[]>`
        SELECT "id", "type", "title", "body", "route", "cityId", "cursor", "scheduledFor"
        FROM "campaigns"
        WHERE "sentAt" IS NULL AND "cancelledAt" IS NULL AND "scheduledFor" <= ${now}
        ORDER BY "scheduledFor", "id" LIMIT 1
        FOR UPDATE SKIP LOCKED`;
      if (!due) return null;
      const people = await tx.user.findMany({
        where: {
          status: 'ACTIVE',
          cityId: due.cityId ?? undefined,
          // Whoever signed up after it went out has not missed anything.
          id: { gt: due.cursor ?? undefined, lt: uuidAt(due.scheduledFor) },
        },
        orderBy: { id: 'asc' },
        take: BATCH,
        select: { id: true },
      });
      const userIds = people.map((p) => p.id);
      const input: NotifyInput = {
        type: due.type,
        title: due.title ?? undefined,
        body: due.body ?? undefined,
        data: { route: due.route ?? '/notifications' },
      };
      if (userIds.length > 0) await this.notifications.write(tx, userIds, input);
      await tx.campaign.update({
        where: { id: due.id },
        data: {
          cursor: userIds.at(-1) ?? due.cursor,
          sentCount: { increment: userIds.length },
          sentAt: userIds.length < BATCH ? now : null,
        },
        select: { id: true },
      });
      return { userIds, input };
    });
  }
}
