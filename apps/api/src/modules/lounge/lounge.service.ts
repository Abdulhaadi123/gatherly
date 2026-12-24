import { Injectable, type OnApplicationBootstrap } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { RepeatingJob } from '../../common/jobs/repeating-job.js';
import { isUniqueViolation } from '../../common/prisma/errors.js';
import type { Env } from '../../config/env.schema.js';
import type { Prisma } from '../../generated/prisma/client.js';
import { CacheService } from '../../infrastructure/cache/cache.service.js';
import { PrismaService } from '../../infrastructure/prisma/prisma.service.js';
import { RealtimeBus } from '../../infrastructure/realtime/realtime.bus.js';
import { ObjectStorage } from '../../infrastructure/storage/object-storage.js';
import { hangPicture } from '../../infrastructure/storage/own-picture.js';

const EVERY_MS = 10 * 60_000;
/** People put into a Lounge with one statement. Small enough to never hold a lock for long. */
const BATCH = 1000;

/** The same picture for every city. */
const COVER_KEY = 'app/lounge-cover-1.jpg';
const COVER_FILE = new URL('./assets/lounge-cover.jpg', import.meta.url);

const describe = (city: string) =>
  `Everybody on Gatherly in ${city}, in one place. Say hello, ask a question, or find company for tonight.`;

/**
 * The Lounge: every city has one circle that everybody there is in from the start, with a group chat.
 *
 * People come in the moment they are let into the app (`settle`). The repeating job makes the Lounge
 * of a new city and puts in whoever was missed. Someone who left a Lounge is not put back.
 */
@Injectable()
export class LoungeService extends RepeatingJob implements OnApplicationBootstrap {
  protected readonly everyMs = EVERY_MS;

  constructor(
    private readonly config: ConfigService<Env, true>,
    private readonly prisma: PrismaService,
    private readonly cache: CacheService,
    private readonly storage: ObjectStorage,
    private readonly bus: RealtimeBus,
  ) {
    super();
  }

  protected enabled(): boolean {
    return this.config.get('NODE_ENV', { infer: true }) !== 'test';
  }

  /** The first Lounges should not wait ten minutes after a deployment. */
  onApplicationBootstrap(): void {
    if (this.enabled()) void this.run();
  }

  protected async work(): Promise<number> {
    // One server at a time is enough. Two at once would do no harm: every step can be repeated.
    if (!(await this.cache.claim('lounge:keep', EVERY_MS / 1000 - 30))) return 0;
    return this.keep();
  }

  /** Makes what is missing: the picture, the Lounges, the people in them. Returns how many came in. */
  async keep(): Promise<number> {
    await hangPicture(this.storage, COVER_KEY, COVER_FILE);
    const cities = await this.prisma.city.findMany({
      where: { isActive: true },
      select: {
        id: true,
        name: true,
        communities: { where: { isLounge: true }, select: { id: true, status: true } },
      },
    });
    let came = 0;
    for (const city of cities) {
      if (this.stopping) break;
      const lounge = city.communities[0] ?? (await this.make(city));
      // An admin may have closed it. Then it stays closed.
      if (lounge?.status === 'APPROVED') came += await this.fill(lounge.id, city.id);
    }
    return came;
  }

  /**
   * Somebody was let in, or moved: they belong in the Lounge of their city and in no other. Never
   * fails the thing that caused it, since the job puts in whoever is missing.
   */
  async settle(userId: string): Promise<void> {
    try {
      const { cityId, status } = await this.prisma.user.findUniqueOrThrow({
        where: { id: userId },
        select: { cityId: true, status: true },
      });
      if (status !== 'ACTIVE' || !cityId) return;
      await this.leaveOthers(userId, cityId);
      const lounge = await this.prisma.community.findFirst({
        where: { cityId, isLounge: true, status: 'APPROVED' },
        select: { id: true },
      });
      if (!lounge) return;
      await this.prisma.$transaction(async (tx) => {
        const { count } = await tx.communityMember.createMany({
          data: [{ communityId: lounge.id, userId }],
          skipDuplicates: true,
        });
        await this.count(tx, lounge.id, count);
      });
    } catch (error) {
      this.logger.warn(`Not in the Lounge yet: ${String(error)}`);
    }
  }

  // ── Internals ───────────────────────────────────────────────────────────────────

  /** After moving to another city. The row goes, so that moving back brings them back. */
  private async leaveOthers(userId: string, cityId: string): Promise<void> {
    const elsewhere = await this.prisma.communityMember.findMany({
      where: { userId, status: 'ACTIVE', community: { isLounge: true, cityId: { not: cityId } } },
      select: { communityId: true, community: { select: { chat: { select: { id: true } } } } },
    });
    for (const { communityId, community } of elsewhere) {
      await this.prisma.$transaction(async (tx) => {
        const { count } = await tx.communityMember.deleteMany({
          where: { communityId, userId, status: 'ACTIVE' },
        });
        await this.count(tx, communityId, -count);
      });
      if (community.chat) this.bus.publish({ kick: { room: community.chat.id, userId } });
    }
  }

  private async count(tx: Prisma.TransactionClient, id: string, change: number): Promise<void> {
    if (change === 0) return;
    await tx.community.update({
      where: { id },
      data: { memberCount: { increment: change } },
      select: { id: true },
    });
  }

  private async make(city: { id: string; name: string }) {
    // Members may have taken the plain name for a circle of their own.
    for (const name of [`${city.name} Lounge`, `${city.name} City Lounge`]) {
      try {
        return await this.prisma.community.create({
          data: {
            name,
            description: describe(city.name),
            category: 'SOCIAL',
            coverKey: COVER_KEY,
            showCreator: false,
            isLounge: true,
            status: 'APPROVED',
            approvedAt: new Date(),
            cityId: city.id,
          },
          select: { id: true, status: true },
        });
      } catch (error) {
        if (!isUniqueViolation(error)) throw error;
      }
    }
    return null;
  }

  /**
   * Everybody of the city who has no place in its Lounge yet. They joined when they were let into the
   * app, not today: otherwise a new Lounge would fill the home page with "just joined".
   */
  private async fill(loungeId: string, cityId: string): Promise<number> {
    let came = 0;
    for (;;) {
      const added = await this.prisma.$transaction(async (tx) => {
        const count = await tx.$executeRaw`
          INSERT INTO "community_members" ("communityId", "userId", "joinedAt")
          SELECT ${loungeId}::uuid, u."id", coalesce(u."approvedAt", u."createdAt")
          FROM "users" u
          WHERE u."cityId" = ${cityId}::uuid AND u."status" = 'ACTIVE'
            AND NOT EXISTS (
              SELECT 1 FROM "community_members" m
              WHERE m."communityId" = ${loungeId}::uuid AND m."userId" = u."id"
            )
          LIMIT ${BATCH}
          ON CONFLICT DO NOTHING`;
        await this.count(tx, loungeId, count);
        return count;
      });
      came += added;
      if (added < BATCH || this.stopping) return came;
    }
  }
}
