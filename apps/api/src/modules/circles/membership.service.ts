import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { Page } from '../../common/pagination/pagination.js';
import { contains } from '../../common/prisma/search.js';
import type { Prisma } from '../../generated/prisma/client.js';
import { PrismaService } from '../../infrastructure/prisma/prisma.service.js';
import { RealtimeBus } from '../../infrastructure/realtime/realtime.bus.js';
import { UserSummaryService } from '../directory/user-summary.service.js';
import { BlocksService } from '../friends/blocks.service.js';
import { NotificationsService } from '../notifications/notifications.service.js';
import { roleToStatus } from './circles.service.js';
import type { MyStatus } from './circles.schemas.js';

/**
 * Joining, leaving, join requests and the People list. Every change to who is in a circle goes through
 * a conditional update, so two people tapping Join together (or one person tapping twice) can never leave
 * the member count wrong.
 */
@Injectable()
export class CircleMembershipService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly summaries: UserSummaryService,
    private readonly notifications: NotificationsService,
    private readonly blocks: BlocksService,
    private readonly bus: RealtimeBus,
  ) {}

  private async approvedCircle(circleId: string) {
    const circle = await this.prisma.community.findFirst({
      where: { id: circleId, status: 'APPROVED' },
      select: {
        id: true,
        name: true,
        requiresApproval: true,
        isLounge: true,
        cityId: true,
        showCreator: true,
      },
    });
    if (!circle)
      throw new NotFoundException({
        code: 'circle_not_found',
        message: 'This circle was not found.',
      });
    return circle;
  }

  /** A Lounge is for the people of its city. */
  private async assertLocal(userId: string, cityId: string): Promise<void> {
    const local = await this.prisma.user.count({ where: { id: userId, cityId } });
    if (local === 0)
      throw new ForbiddenException({
        code: 'other_city',
        message: 'This is for people of another city.',
      });
  }

  /** The caller must be an owner or admin of the circle. Says which of the two. */
  async assertAdmin(userId: string, circleId: string): Promise<'OWNER' | 'ADMIN'> {
    const role = await this.adminRole(userId, circleId);
    if (!role)
      throw new ForbiddenException({
        code: 'not_circle_admin',
        message: 'Only the people who run this circle can do that.',
      });
    return role;
  }

  private async adminRole(userId: string, circleId: string): Promise<'OWNER' | 'ADMIN' | null> {
    const member = await this.prisma.communityMember.findUnique({
      where: { communityId_userId: { communityId: circleId, userId } },
      select: { role: true, status: true },
    });
    return member?.status === 'ACTIVE' && member.role !== 'MEMBER' ? member.role : null;
  }

  /** Join (or ask to join). Idempotent: asking again changes nothing and reports where you stand. */
  async join(userId: string, circleId: string): Promise<{ myStatus: MyStatus }> {
    const circle = await this.approvedCircle(circleId);
    if (circle.isLounge) await this.assertLocal(userId, circle.cityId);
    const wanted = circle.requiresApproval ? 'REQUESTED' : 'ACTIVE';

    const outcome = await this.prisma.$transaction(async (tx) => {
      const bump = () =>
        wanted === 'ACTIVE'
          ? tx.community.update({
              where: { id: circleId },
              data: { memberCount: { increment: 1 } },
            })
          : Promise.resolve(null);

      const created = await tx.communityMember.createMany({
        data: [{ communityId: circleId, userId, role: 'MEMBER', status: wanted }],
        skipDuplicates: true,
      });
      if (created.count === 1) {
        await bump();
        return { changed: true, notify: true, status: wanted, role: 'MEMBER' as const };
      }
      // A row exists. Someone who left may come back; anything else is reported as it is. Asking again
      // within a day of the last time does not notify the owner again (ask, take back, ask would spam them).
      const comeBack = (where: { joinedAt?: { lt: Date } }) =>
        tx.communityMember.updateMany({
          where: { communityId: circleId, userId, status: 'LEFT', ...where },
          data: { status: wanted, role: 'MEMBER', joinedAt: new Date() },
        });
      const afterAWhile = await comeBack({ joinedAt: { lt: new Date(Date.now() - 86_400_000) } });
      const back = afterAWhile.count === 1 ? afterAWhile : await comeBack({});
      if (back.count === 1) {
        await bump();
        return {
          changed: true,
          notify: afterAWhile.count === 1,
          status: wanted,
          role: 'MEMBER' as const,
        };
      }
      const current = await tx.communityMember.findUniqueOrThrow({
        where: { communityId_userId: { communityId: circleId, userId } },
        select: { status: true, role: true },
      });
      return { changed: false, notify: false, ...current };
    });

    if (outcome.status === 'BANNED')
      throw new ForbiddenException({
        code: 'banned_from_circle',
        message: 'You cannot join this circle.',
      });
    if (outcome.notify && wanted === 'REQUESTED') await this.tellAdminsAboutRequest(userId, circle);

    return {
      myStatus: outcome.status === 'REQUESTED' ? 'requested' : roleToStatus(outcome.role),
    };
  }

  /** Leave a circle, or take back a request. The owner cannot leave (the circle would have no one running it). */
  async leave(userId: string, circleId: string): Promise<{ myStatus: MyStatus }> {
    await this.prisma.$transaction(async (tx) => {
      const member = await tx.communityMember.findUnique({
        where: { communityId_userId: { communityId: circleId, userId } },
        select: { status: true, role: true },
      });
      if (!member || (member.status !== 'ACTIVE' && member.status !== 'REQUESTED')) return;
      if (member.role === 'OWNER')
        throw new ConflictException({
          code: 'owner_cannot_leave',
          message: 'You run this circle, so you cannot leave it.',
        });
      const left = await tx.communityMember.updateMany({
        where: { communityId: circleId, userId, status: member.status },
        data: { status: 'LEFT' },
      });
      if (left.count === 1 && member.status === 'ACTIVE')
        await tx.community.update({
          where: { id: circleId },
          data: { memberCount: { decrement: 1 } },
        });
    });
    await this.closeChat(userId, circleId);
    return { myStatus: 'none' };
  }

  /** Whoever left the Lounge stops hearing its chat at once. The other circles have none. */
  private async closeChat(userId: string, circleId: string): Promise<void> {
    const chat = await this.prisma.conversation.findUnique({
      where: { communityId: circleId },
      select: { id: true },
    });
    if (chat) this.bus.publish({ kick: { room: chat.id, userId } });
  }

  /**
   * Someone is leaving for good: they come out of every circle, and one they ran goes to whoever has
   * helped run it, or belonged to it, the longest. A circle with nobody left is archived.
   */
  async leaveAll(userId: string): Promise<void> {
    const mine = await this.prisma.communityMember.findMany({
      where: { userId, status: { in: ['ACTIVE', 'REQUESTED'] } },
      select: { communityId: true, role: true, status: true },
    });
    for (const { communityId, role, status } of mine)
      await this.prisma.$transaction(async (tx) => {
        const left = await tx.communityMember.updateMany({
          where: { communityId, userId, status },
          data: { status: 'LEFT', role: 'MEMBER' },
        });
        if (left.count === 0 || status !== 'ACTIVE') return;
        const next = role === 'OWNER' ? await this.successor(tx, communityId) : null;
        if (next)
          await tx.communityMember.update({
            where: { communityId_userId: { communityId, userId: next } },
            data: { role: 'OWNER' },
          });
        await tx.community.update({
          where: { id: communityId },
          data: {
            memberCount: { decrement: 1 },
            ...(role === 'OWNER' && !next ? { status: 'ARCHIVED' as const } : {}),
          },
          select: { id: true },
        });
      });
  }

  private async successor(tx: Prisma.TransactionClient, communityId: string) {
    for (const role of ['ADMIN', 'MEMBER'] as const) {
      const next = await tx.communityMember.findFirst({
        where: { communityId, role, status: 'ACTIVE', user: { status: 'ACTIVE' } },
        orderBy: [{ joinedAt: 'asc' }, { userId: 'asc' }],
        select: { userId: true },
      });
      if (next) return next.userId;
    }
    return null;
  }

  // ── People ──────────────────────────────────────────────────────────────────────

  async members(
    viewerId: string,
    circleId: string,
    { q, cursor, limit }: { q?: string; cursor?: string; limit: number },
  ) {
    const circle = await this.approvedCircle(circleId);
    const page = await this.roster(
      circleId,
      {
        status: 'ACTIVE',
        // Blocking hides people from each other here too, in both directions.
        user: {
          status: 'ACTIVE',
          ...(q ? { displayName: contains(q) } : {}),
          ...this.blocks.visibleTo(viewerId),
        },
      },
      'asc',
      cursor,
      limit,
    );
    // Who runs it is not said here either when they chose not to be named.
    const anonymous =
      !circle.showCreator &&
      page.items.some((member) => member.role === 'OWNER') &&
      (await this.adminRole(viewerId, circleId)) === null;
    return {
      ...page,
      items: page.items.map(({ since, ...member }) => ({
        ...member,
        role: anonymous && member.role === 'OWNER' ? ('MEMBER' as const) : member.role,
        joinedAt: since,
      })),
    };
  }

  /** One page of the people who stand a certain way with a circle, and since when. */
  private async roster(
    circleId: string,
    where: Prisma.CommunityMemberWhereInput,
    order: Prisma.SortOrder,
    cursor: string | undefined,
    limit: number,
  ) {
    const rows = await this.prisma.communityMember.findMany({
      where: { ...where, communityId: circleId },
      orderBy: [{ joinedAt: order }, { userId: order }],
      take: limit + 1,
      ...(cursor
        ? { cursor: { communityId_userId: { communityId: circleId, userId: cursor } }, skip: 1 }
        : {}),
      select: { userId: true, role: true, joinedAt: true },
    });
    const hasMore = rows.length > limit;
    const slice = hasMore ? rows.slice(0, limit) : rows;
    const people = await this.summaries.summaries(slice.map((r) => r.userId));
    return {
      items: slice.flatMap((r) => {
        const user = people.get(r.userId);
        return user ? [{ user, role: r.role, since: r.joinedAt.toISOString() }] : [];
      }),
      nextCursor: hasMore ? (slice.at(-1)?.userId ?? null) : null,
    } satisfies Page<unknown>;
  }

  /** People who were put out, the last one first. */
  async removed(userId: string, circleId: string, cursor: string | undefined, limit: number) {
    await this.assertAdmin(userId, circleId);
    const page = await this.roster(circleId, { status: 'BANNED' }, 'desc', cursor, limit);
    return {
      ...page,
      items: page.items.map(({ user, since }) => ({ user, removedAt: since })),
    };
  }

  // ── Requests (circles that ask people to request) ───────────────────────────────

  async requests(userId: string, circleId: string, cursor: string | undefined, limit: number) {
    await this.assertAdmin(userId, circleId);
    const page = await this.roster(circleId, { status: 'REQUESTED' }, 'asc', cursor, limit);
    return {
      ...page,
      items: page.items.map(({ user, since }) => ({ user, requestedAt: since })),
    };
  }

  async decide(
    adminId: string,
    circleId: string,
    targetId: string,
    decision: 'accept' | 'decline',
  ) {
    await this.assertAdmin(adminId, circleId);
    const circle = await this.approvedCircle(circleId);
    const accepted = decision === 'accept';
    await this.prisma.$transaction(async (tx) => {
      const moved = await tx.communityMember.updateMany({
        where: { communityId: circleId, userId: targetId, status: 'REQUESTED' },
        data: { status: accepted ? 'ACTIVE' : 'LEFT', joinedAt: new Date() },
      });
      if (moved.count === 0)
        throw new NotFoundException({
          code: 'request_not_found',
          message: 'This request is no longer there.',
        });
      if (accepted)
        await tx.community.update({
          where: { id: circleId },
          data: { memberCount: { increment: 1 } },
        });
    });
    await this.notifications.notifySafely(
      targetId,
      accepted
        ? {
            type: 'circle_request_accepted',
            data: { route: `/circles/${circleId}`, name: circle.name },
          }
        : {
            type: 'circle_request_declined',
            data: { route: '/circles/mine', name: circle.name },
          },
    );
    return { myStatus: accepted ? ('member' as const) : ('none' as const) };
  }

  private async tellAdminsAboutRequest(userId: string, circle: { id: string; name: string }) {
    const [admins, person] = await Promise.all([
      this.prisma.communityMember.findMany({
        where: { communityId: circle.id, status: 'ACTIVE', role: { in: ['OWNER', 'ADMIN'] } },
        select: { userId: true },
        take: 20,
      }),
      this.prisma.user.findUniqueOrThrow({ where: { id: userId }, select: { displayName: true } }),
    ]);
    await this.notifications.notifyManySafely(
      admins.map((a) => a.userId),
      {
        type: 'circle_join_request',
        data: { route: `/circles/${circle.id}`, name: circle.name, person: person.displayName },
      },
    );
  }
}
