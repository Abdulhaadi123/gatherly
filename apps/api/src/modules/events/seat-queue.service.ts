import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { RepeatingJob } from '../../common/jobs/repeating-job.js';
import type { Env } from '../../config/env.schema.js';
import { CacheService } from '../../infrastructure/cache/cache.service.js';
import { PrismaService } from '../../infrastructure/prisma/prisma.service.js';
import { RegistrationsService } from './registrations.service.js';

const EVERY_MS = 60_000;

/**
 * An event without a host has nobody to answer a request for a seat, so the app does: whoever asked
 * first is in first, until every seat is taken. The others keep their place in the line, and a seat
 * somebody gives up goes to the next one.
 */
@Injectable()
export class SeatQueueService extends RepeatingJob {
  protected readonly everyMs = EVERY_MS;

  constructor(
    private readonly config: ConfigService<Env, true>,
    private readonly prisma: PrismaService,
    private readonly cache: CacheService,
    private readonly registrations: RegistrationsService,
  ) {
    super();
  }

  protected enabled(): boolean {
    return this.config.get('NODE_ENV', { infer: true }) !== 'test';
  }

  protected async work(now: Date): Promise<number> {
    // One server at a time is enough; two at once would find the seats guarded by the database.
    if (!(await this.cache.claim('events:seat-queue', EVERY_MS / 1000 - 10))) return 0;
    return this.letIn(now);
  }

  /** Answers the requests there is a seat for. Returns how many people came in. */
  async letIn(now = new Date()): Promise<number> {
    const events = await this.prisma.event.findMany({
      where: {
        isHostless: true,
        status: 'PUBLISHED',
        startsAt: { gt: now },
        registrations: { some: { status: 'REQUESTED' } },
      },
      select: { id: true, title: true, isPaid: true, capacity: true, attendeeCount: true, minTier: true }, // prettier-ignore
    });
    let done = 0;
    for (const event of events) {
      const room = event.capacity === null ? undefined : event.capacity - event.attendeeCount;
      if (room !== undefined && room <= 0) continue;
      const line = await this.prisma.registration.findMany({
        where: {
          eventId: event.id,
          status: 'REQUESTED',
          // Somebody suspended or moved to another tier since they asked is passed over.
          user: { status: 'ACTIVE', ...(event.minTier && { tier: { lte: event.minTier } }) },
        },
        orderBy: [{ requestedAt: 'asc' }, { id: 'asc' }],
        take: room ?? 500,
        select: { id: true, userId: true, ticketTypeId: true },
      });
      for (const row of line) {
        if (this.stopping) return done;
        try {
          await this.registrations.approve(event, row);
          done += 1;
        } catch (error) {
          // They took the request back, or the last seat went, a moment ago.
          this.logger.debug(`Request ${row.id} not answered: ${String(error)}`);
        }
      }
    }
    return done;
  }
}
