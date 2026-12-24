import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { RepeatingJob } from '../../common/jobs/repeating-job.js';
import { uuidAt } from '../../common/utils/uuid-time.js';
import type { Env } from '../../config/env.schema.js';
import { CacheService } from '../../infrastructure/cache/cache.service.js';
import { PrismaService } from '../../infrastructure/prisma/prisma.service.js';
import { GamesService } from '../games/games.service.js';
import { ErasureService } from './erasure.service.js';
import { VoiceService } from '../voice/voice.service.js';

const HOUR_MS = 3_600_000;
const DAY_MS = 24 * HOUR_MS;
/** Rows per statement: small enough that nobody waits on a lock. */
const BATCH = 5000;
const MAX_BATCHES = 40;

const EMAIL_CODES_KEPT_MS = 2 * DAY_MS;
const NOTIFICATIONS_KEPT_MS = 90 * DAY_MS;

export type Swept = {
  sessions: number;
  emailCodes: number;
  notifications: number;
  voiceSeats: number;
  games: number;
  posts: number;
  /** Deleted posts that stay for their comments, emptied of pictures and earlier words. */
  leftPosts: number;
  comments: number;
  messages: number;
};

/**
 * Throws away rows nobody can use any more. A busy phone signs in again every quarter of an hour and
 * leaves a used-up session behind each time, so without this the table would only ever grow.
 */
@Injectable()
export class MaintenanceService extends RepeatingJob {
  protected readonly everyMs = HOUR_MS;

  constructor(
    private readonly config: ConfigService<Env, true>,
    private readonly prisma: PrismaService,
    private readonly cache: CacheService,
    private readonly games: GamesService,
    private readonly voice: VoiceService,
    private readonly erasure: ErasureService,
  ) {
    super();
  }

  protected enabled(): boolean {
    return this.config.get('NODE_ENV', { infer: true }) !== 'test';
  }

  protected async work(now: Date): Promise<number> {
    // With several servers one of them does it; if two ever do, they only find less to delete.
    if (!(await this.cache.claim('maintenance:sweep', HOUR_MS / 1000 - 60))) return 0;
    const swept = await this.sweep(now);
    this.logger.log(`Swept ${JSON.stringify(swept)}`);
    return Object.values(swept).reduce((sum, count) => sum + count, 0);
  }

  async sweep(now = new Date()): Promise<Swept> {
    const codesBefore = uuidAt(new Date(now.getTime() - EMAIL_CODES_KEPT_MS));
    const noticesBefore = uuidAt(new Date(now.getTime() - NOTIFICATIONS_KEPT_MS));
    return {
      sessions: await this.inBatches(
        () => this.prisma.$executeRaw`
          DELETE FROM "sessions" WHERE "id" IN (
            SELECT "id" FROM "sessions" WHERE "expiresAt" < ${now} LIMIT ${BATCH})`,
      ),
      emailCodes: await this.inBatches(
        () => this.prisma.$executeRaw`
          DELETE FROM "email_codes" WHERE "id" IN (
            SELECT "id" FROM "email_codes" WHERE "id" < ${codesBefore}::uuid LIMIT ${BATCH})`,
      ),
      notifications: await this.inBatches(
        () => this.prisma.$executeRaw`
          DELETE FROM "notifications" WHERE "id" IN (
            SELECT "id" FROM "notifications" WHERE "id" < ${noticesBefore}::uuid LIMIT ${BATCH})`,
      ),
      voiceSeats: await this.voice.tidy(now),
      games: await this.games.tidy(now),
      ...(await this.erasure.erase(now)),
    };
  }

  private async inBatches(remove: () => Promise<number>): Promise<number> {
    let total = 0;
    for (let batch = 0; batch < MAX_BATCHES && !this.stopping; batch += 1) {
      const removed = await remove();
      total += removed;
      if (removed < BATCH) break;
    }
    return total;
  }
}
