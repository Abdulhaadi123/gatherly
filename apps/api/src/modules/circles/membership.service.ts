import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { Page } from '../../common/pagination/pagination.js';
import { PrismaService } from '../../infrastructure/prisma/prisma.service.js';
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
  ) {}

  private async approvedCircle(circleId: string) {
    const circle = await this.prisma.community.findFirst({
      where: { id: circleId, status: 'APPROVED' },
      select: { id: true, name: true, requiresApproval: true },
    });
    if (!circle)
      throw new NotFoundException({
        code: 'circle_not_found',
        message: 'This circle was not found.',
      });
    return circle;
  }

  /** The caller must be an owner or admin of the circle. */
  async assertAdmin(userId: string, circleId: string): Promise<void> {
    const member = await this.prisma.communityMember.findUnique({
      where: { communityId_userId: { communityId: circleId, userId } },
      select: { role: true, status: true },
    });
    if (!member || member.status !== 'ACTIVE' || member.role === 'MEMBER')
      throw new ForbiddenException({
        code: 'not_circle_admin',
        message: 'Only the people who run this circle can do that.',
      });
  }

  /** Join (or ask to join). Idempotent: asking again changes nothing and reports where you stand. */
  async join(userId: string, circleId: string): Promise<{ myStatus: MyStatus }> {
    const circle = await this.approvedCircle(circleId);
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
    return { myStatus: 'none' };
  }

  // ── People ──────────────────────────────────────────────────────────────────────

  async members(viewerId: string, circleId: string, cursor: string | undefined, limit: number) {
    await this.approvedCircle(circleId);
    const rows = await this.prisma.communityMember.findMany({
      where: {
        communityId: circleId,
        status: 'ACTIVE',
        // Blocking hides people from each other here too, in both directions.
        user: { status: 'ACTIVE', ...this.blocks.visibleTo(viewerId) },
      },
      orderBy: [{ joinedAt: 'asc' }, { userId: 'asc' }],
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
        return user ? [{ user, role: r.role, joinedAt: r.joinedAt.toISOString() }] : [];
      }),
      nextCursor: hasMore ? (slice.at(-1)?.userId ?? null) : null,
    } satisfies Page<unknown>;
  }

  // ── Requests (circles that ask people to request) ───────────────────────────────

  async requests(userId: string, circleId: string, cursor: string | undefined, limit: number) {
    await this.assertAdmin(userId, circleId);
    const rows = await this.prisma.communityMember.findMany({
      where: { communityId: circleId, status: 'REQUESTED' },
      orderBy: [{ joinedAt: 'asc' }, { userId: 'asc' }],
      take: limit + 1,
      ...(cursor
        ? { cursor: { communityId_userId: { communityId: circleId, userId: cursor } }, skip: 1 }
        : {}),
      select: { userId: true, joinedAt: true },
    });
    const hasMore = rows.length > limit;
    const slice = hasMore ? rows.slice(0, limit) : rows;
    const people = await this.summaries.summaries(slice.map((r) => r.userId));
    return {
      items: slice.flatMap((r) => {
        const user = people.get(r.userId);
        return user ? [{ user, requestedAt: r.joinedAt.toISOString() }] : [];
      }),
      nextCursor: hasMore ? (slice.at(-1)?.userId ?? null) : null,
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
    await Promise.all(
      admins.map((a) =>
        this.notifications.notifySafely(a.userId, {
          type: 'circle_join_request',
          data: { route: `/circles/${circle.id}`, name: circle.name, person: person.displayName },
        }),
      ),
    );
  }
}
