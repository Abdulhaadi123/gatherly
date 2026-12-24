import { Injectable } from '@nestjs/common';
import { z } from 'zod';
import { PrismaService } from '../../infrastructure/prisma/prisma.service.js';
import { UserSummaryService, userSummarySchema } from '../directory/user-summary.service.js';
import { BlocksService } from './blocks.service.js';
import { ConnectionsService } from './connections.service.js';

const SINCE_MS = 7 * 86_400_000;
const MAX_ITEMS = 10;
const MAX_FRIENDS = 1000;

export const friendActivitySchema = z.object({
  items: z.array(
    z.object({
      kind: z.enum(['circle', 'event']),
      /** The circle or event to open. */
      refId: z.uuid(),
      name: z.string(),
      user: userSummarySchema,
      at: z.iso.datetime(),
    }),
  ),
});
export type FriendActivity = z.infer<typeof friendActivitySchema>['items'][number];

/** "Sara just joined Book Lovers": what my friends did this week, if they let friends see it. */
@Injectable()
export class FriendActivityService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly blocks: BlocksService,
    private readonly connections: ConnectionsService,
    private readonly summaries: UserSummaryService,
  ) {}

  async latest(viewerId: string): Promise<FriendActivity[]> {
    const since = new Date(Date.now() - SINCE_MS);
    const friends = await this.connections.friendIds(viewerId, MAX_FRIENDS);
    if (friends.length === 0) return [];
    const shown = await this.prisma.user.findMany({
      where: {
        id: { in: friends },
        status: 'ACTIVE',
        NOT: { settings: { activityToFriends: false } },
        ...this.blocks.visibleTo(viewerId),
      },
      select: { id: true },
    });
    const userId = { in: shown.map((u) => u.id) };
    const [circles, seats] = await Promise.all([
      this.prisma.communityMember.findMany({
        where: {
          joinedAt: { gt: since },
          status: 'ACTIVE',
          userId,
          community: { status: 'APPROVED' },
        },
        orderBy: { joinedAt: 'desc' },
        take: MAX_ITEMS,
        select: { userId: true, joinedAt: true, community: { select: { id: true, name: true } } },
      }),
      this.prisma.registration.findMany({
        where: {
          confirmedAt: { gt: since },
          status: 'CONFIRMED',
          userId,
          // An evening for women or men only is their own business.
          event: { status: 'PUBLISHED', audience: 'EVERYONE', endsAt: { gt: new Date() } },
        },
        orderBy: { confirmedAt: 'desc' },
        take: MAX_ITEMS,
        select: { userId: true, confirmedAt: true, event: { select: { id: true, title: true } } },
      }),
    ]);
    const all = [
      ...circles.map((row) => ({
        kind: 'circle' as const,
        refId: row.community.id,
        name: row.community.name,
        userId: row.userId,
        at: row.joinedAt,
      })),
      ...seats.map((row) => ({
        kind: 'event' as const,
        refId: row.event.id,
        name: row.event.title,
        userId: row.userId,
        at: row.confirmedAt!,
      })),
    ]
      .sort((a, b) => b.at.getTime() - a.at.getTime())
      .slice(0, MAX_ITEMS);
    const people = await this.summaries.summaries([...new Set(all.map((item) => item.userId))]);
    return all.flatMap(({ userId: id, at, ...item }) => {
      const user = people.get(id);
      return user ? [{ ...item, user, at: at.toISOString() }] : [];
    });
  }
}
