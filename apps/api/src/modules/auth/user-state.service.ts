import { Injectable } from '@nestjs/common';
import type { UserStatus } from '../../generated/prisma/enums.js';
import { CacheService } from '../../infrastructure/cache/cache.service.js';
import { PrismaService } from '../../infrastructure/prisma/prisma.service.js';

export interface UserState {
  status: UserStatus;
  /** ISO time until which they cannot publish anything, or null. */
  mutedUntil: string | null;
}

const TTL_SECONDS = 60;
const key = (userId: string) => `ustate:${userId}`;

/**
 * "Is this account allowed in right now?" asked on every authenticated request. Answered from Redis
 * (one GET); the database is consulted at most once a minute per user, and the cache entry is dropped
 * the moment an admin approves, suspends or bans, so changes take effect immediately.
 */
@Injectable()
export class UserStateService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly cache: CacheService,
  ) {}

  async get(userId: string): Promise<UserState | null> {
    const cached = await this.cache.getJson<UserState>(key(userId));
    if (cached) return cached;

    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { status: true, mutedUntil: true },
    });
    if (!user) return null;
    const state = { status: user.status, mutedUntil: user.mutedUntil?.toISOString() ?? null };
    await this.cache.setJson(key(userId), state, TTL_SECONDS);
    return state;
  }

  /** Call after any status change. */
  invalidate(userId: string): Promise<void> {
    return this.cache.del(key(userId));
  }
}
