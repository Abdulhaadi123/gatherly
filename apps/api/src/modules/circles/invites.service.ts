import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import type { CursorQuery } from '../../common/pagination/pagination.js';
import { PrismaService } from '../../infrastructure/prisma/prisma.service.js';
import { UserSummaryService } from '../directory/user-summary.service.js';
import { ConnectionsService } from '../friends/connections.service.js';
import { NotificationsService } from '../notifications/notifications.service.js';

/**
 * "Invite connections": a member can invite each of their friends to a circle once. People who are
 * not friends, are already in, or were already invited by you are skipped, never errors.
 */
@Injectable()
export class CircleInvitesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly summaries: UserSummaryService,
    private readonly notifications: NotificationsService,
    private readonly connections: ConnectionsService,
  ) {}

  /** The caller must belong to the circle to invite into it. Returns the circle's name. */
  private async inviterCircle(userId: string, circleId: string) {
    const circle = await this.prisma.community.findFirst({
      where: { id: circleId, status: 'APPROVED' },
      select: { id: true, name: true, isLounge: true, cityId: true },
    });
    if (!circle)
      throw new NotFoundException({
        code: 'circle_not_found',
        message: 'This circle was not found.',
      });
    const member = await this.prisma.communityMember.findUnique({
      where: { communityId_userId: { communityId: circleId, userId } },
      select: { status: true },
    });
    if (member?.status !== 'ACTIVE')
      throw new ForbiddenException({
        code: 'not_a_member',
        message: 'Join this circle to invite people.',
      });
    return circle;
  }

  /** Those who may join: only the people of a city can be asked into its Lounge. */
  private async welcome(
    circle: { isLounge: boolean; cityId: string },
    ids: string[],
  ): Promise<string[]> {
    if (!circle.isLounge || ids.length === 0) return ids;
    const local = await this.prisma.user.findMany({
      where: { id: { in: ids }, cityId: circle.cityId },
      select: { id: true },
    });
    const here = new Set(local.map((user) => user.id));
    return ids.filter((id) => here.has(id));
  }

  /** My friends, each marked: can be invited / already in the circle / already invited by me. */
  async invitable(userId: string, circleId: string, query: CursorQuery) {
    const circle = await this.inviterCircle(userId, circleId);
    const page = await this.connections.friendIdsPage(userId, query);
    const friendIds = await this.welcome(circle, page.items);

    const [inside, invited, people] = await Promise.all([
      this.prisma.communityMember.findMany({
        where: {
          communityId: circleId,
          userId: { in: friendIds },
          status: { in: ['ACTIVE', 'REQUESTED'] },
        },
        select: { userId: true },
      }),
      this.prisma.communityInvite.findMany({
        where: { communityId: circleId, senderId: userId, receiverId: { in: friendIds } },
        select: { receiverId: true },
      }),
      this.summaries.summaries(friendIds),
    ]);
    const inCircle = new Set(inside.map((m) => m.userId));
    const alreadyInvited = new Set(invited.map((i) => i.receiverId));

    return {
      items: friendIds.flatMap((id) => {
        const user = people.get(id);
        if (!user) return [];
        const state = inCircle.has(id)
          ? ('member' as const)
          : alreadyInvited.has(id)
            ? ('invited' as const)
            : ('can_invite' as const);
        return [{ user, state }];
      }),
      nextCursor: page.nextCursor,
    };
  }

  async invite(userId: string, circleId: string, userIds: string[]): Promise<{ invited: number }> {
    const circle = await this.inviterCircle(userId, circleId);
    const wanted = [...new Set(userIds)].filter((id) => id !== userId);

    const friendIds = await this.welcome(
      circle,
      await this.connections.friendsAmong(userId, wanted),
    );
    if (friendIds.length === 0) return { invited: 0 };

    const [inside, before, sender] = await Promise.all([
      this.prisma.communityMember.findMany({
        where: {
          communityId: circleId,
          userId: { in: friendIds },
          status: { in: ['ACTIVE', 'REQUESTED'] },
        },
        select: { userId: true },
      }),
      this.prisma.communityInvite.findMany({
        where: { communityId: circleId, senderId: userId, receiverId: { in: friendIds } },
        select: { receiverId: true },
      }),
      this.prisma.user.findUniqueOrThrow({ where: { id: userId }, select: { displayName: true } }),
    ]);
    const skip = new Set([...inside.map((m) => m.userId), ...before.map((i) => i.receiverId)]);
    const fresh = friendIds.filter((id) => !skip.has(id));
    if (fresh.length === 0) return { invited: 0 };

    const created = await this.prisma.communityInvite.createMany({
      data: fresh.map((receiverId) => ({ communityId: circleId, senderId: userId, receiverId })),
      skipDuplicates: true,
    });
    await this.notifications.notifyManySafely(fresh, {
      type: 'circle_invite',
      data: { route: `/circles/${circleId}`, name: circle.name, person: sender.displayName },
    });
    return { invited: created.count };
  }
}
