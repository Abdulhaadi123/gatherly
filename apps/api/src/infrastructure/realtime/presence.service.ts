import { Injectable } from '@nestjs/common';
import { CacheService } from '../cache/cache.service.js';
import { PrismaService } from '../prisma/prisma.service.js';

/** Longer than any question about "now" (see `hereWithin`). */
const KEPT_S = 5 * 60;
/** The database only has to know the day somebody was here, not the second. */
const NOTED_EVERY_MS = 15 * 60_000;
const key = (userId: string) => `seen:${userId}`;

/**
 * Who has the app open.
 *
 * "Right now" lives in Redis: with ten thousand phones online it is written hundreds of times a second,
 * and each write to the members table would touch every index of its widest row. The table gets
 * `lastActiveAt` at most four times an hour per person, which is all that Meet and the numbers need.
 * Without Redis nobody shows as active, and everything else goes on.
 */
@Injectable()
export class PresenceService {
  /** When this server last wrote somebody down. Holds only those of the last quarter of an hour. */
  private readonly noted = new Map<string, number>();

  constructor(
    private readonly prisma: PrismaService,
    private readonly cache: CacheService,
  ) {}

  /** These people are here. Never fails what they are doing. */
  async seen(userIds: string[]): Promise<void> {
    if (userIds.length === 0) return;
    const now = Date.now();
    await Promise.all([this.cache.setMany(userIds.map(key), now, KEPT_S), this.note(userIds, now)]);
  }

  /** Which of these people were here within `ms`. */
  async hereWithin(ms: number, userIds: string[]): Promise<Set<string>> {
    if (userIds.length === 0) return new Set();
    const seen = await this.cache.getMany<number>(userIds.map(key));
    const since = Date.now() - ms;
    return new Set(userIds.filter((_, position) => (seen[position] ?? 0) > since));
  }

  private async note(userIds: string[], now: number): Promise<void> {
    const before = now - NOTED_EVERY_MS;
    // In the order they were written down, so the oldest are in front.
    for (const [userId, at] of this.noted) {
      if (at > before) break;
      this.noted.delete(userId);
    }
    const due = userIds.filter((userId) => !this.noted.has(userId));
    if (due.length === 0) return;
    for (const userId of due) this.noted.set(userId, now);
    await this.prisma.user
      .updateMany({
        // Another server may have done it a minute ago.
        where: {
          id: { in: due },
          OR: [{ lastActiveAt: null }, { lastActiveAt: { lt: new Date(before) } }],
        },
        data: { lastActiveAt: new Date(now) },
      })
      .catch(() => {
        // Not written down after all: the next sign of life tries again.
        for (const userId of due) this.noted.delete(userId);
      });
  }
}
