import { Injectable } from '@nestjs/common';
import { CacheService } from '../../infrastructure/cache/cache.service.js';
import { PrismaService } from '../../infrastructure/prisma/prisma.service.js';
import { UserSummaryService } from '../directory/user-summary.service.js';
import { BlocksService } from '../friends/blocks.service.js';

const CLOSEST_TTL_S = 600;
/** Whoever I write with most is among the chats that moved last; and past this many, it is just "a lot". */
const CHATS = 50;
const MESSAGES = 5000;

interface Closest {
  userId: string;
  messages: number;
}

/** What "Your activity" says: four numbers, and the person I write with most. */
@Injectable()
export class ActivityService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly cache: CacheService,
    private readonly summaries: UserSummaryService,
    private readonly blocks: BlocksService,
  ) {}

  async of(userId: string) {
    const [counts, closest] = await Promise.all([this.counts(userId), this.closest(userId)]);
    return { ...counts, closest };
  }

  private async counts(userId: string) {
    const [events, circles, people, photos] = await Promise.all([
      this.prisma.registration.count({
        where: {
          userId,
          status: { in: ['CONFIRMED', 'ATTENDED'] },
          event: { status: { not: 'CANCELLED' }, endsAt: { lte: new Date() } },
        },
      }),
      this.prisma.communityMember.count({
        where: { userId, status: 'ACTIVE', community: { status: 'APPROVED' } },
      }),
      this.prisma.connection.count({
        where: { status: 'ACCEPTED', OR: [{ requesterId: userId }, { addresseeId: userId }] },
      }),
      // Pictures shared on the walls of events.
      this.prisma.post.count({
        where: { authorId: userId, linkedEventId: { not: null }, videoKey: null, deletedAt: null },
      }),
    ]);
    return { events, circles, people, photos };
  }

  private async closest(userId: string) {
    const found = await this.cache.remember(`closest:${userId}`, CLOSEST_TTL_S, () =>
      this.mostMessages(userId),
    );
    if (!found) return null;
    // Asked every time: they may have blocked me since.
    const there = await this.prisma.user.count({
      where: { id: found.userId, status: 'ACTIVE', ...this.blocks.visibleTo(userId) },
    });
    const user = there
      ? (await this.summaries.summaries([found.userId])).get(found.userId)
      : undefined;
    return user ? { user, messages: found.messages } : null;
  }

  private async mostMessages(userId: string) {
    const [row] = await this.prisma.$queryRaw<Closest[]>`
      SELECT other."userId", said.messages
      FROM (
        SELECT c."id"
        FROM "conversation_members" me
        JOIN "conversations" c ON c."id" = me."conversationId" AND c."type" = 'DIRECT'
        WHERE me."userId" = ${userId}::uuid AND c."lastMessageAt" IS NOT NULL
        ORDER BY c."lastMessageAt" DESC
        LIMIT ${CHATS}
      ) chat
      JOIN "conversation_members" other
        ON other."conversationId" = chat."id" AND other."userId" <> ${userId}::uuid
      CROSS JOIN LATERAL (
        SELECT count(*)::int AS messages
        FROM (
          SELECT 1 FROM "messages" m
          WHERE m."conversationId" = chat."id" AND m."kind" <> 'SYSTEM'
          LIMIT ${MESSAGES}
        ) counted
      ) said
      WHERE said.messages > 0
      ORDER BY said.messages DESC
      LIMIT 1`;
    return row;
  }
}
