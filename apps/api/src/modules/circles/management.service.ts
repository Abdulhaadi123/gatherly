import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../infrastructure/prisma/prisma.service.js';
import { NotificationsService } from '../notifications/notifications.service.js';
import { ImageUploadsService } from '../uploads/image-uploads.service.js';
import { CirclesService } from './circles.service.js';
import { type CircleDetail, COVER_FOLDER, type UpdateCircleInput } from './circles.schemas.js';
import { CircleMembershipService } from './membership.service.js';

const memberNotFound = () =>
  new NotFoundException({
    code: 'member_not_found',
    message: 'This person is not there any more.',
  });

const ownerOnly = () =>
  new ForbiddenException({
    code: 'not_circle_owner',
    message: 'Only the owner of this circle can do that.',
  });

/** Running a circle: what it says about itself, who helps, and who has to go. */
@Injectable()
export class CircleManagementService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly circles: CirclesService,
    private readonly membership: CircleMembershipService,
    private readonly notifications: NotificationsService,
    private readonly uploads: ImageUploadsService,
  ) {}

  /** The name stays: it is what the team approved and what people know the circle by. */
  async update(
    adminId: string,
    circleId: string,
    { coverKey, skillId, ...rest }: UpdateCircleInput,
  ): Promise<CircleDetail> {
    const role = await this.membership.assertAdmin(adminId, circleId);
    // "Run by" is about the owner's own name.
    if (rest.showCreator !== undefined && role !== 'OWNER') throw ownerOnly();
    if (skillId) await this.circles.assertSkill(skillId);
    const cover = coverKey ? await this.uploads.verify(adminId, COVER_FOLDER, coverKey) : undefined;

    await this.prisma.$transaction(async (tx) => {
      const changed = await tx.community.updateMany({
        where: { id: circleId, status: 'APPROVED' },
        data: { ...rest, skillId, coverKey: cover },
      });
      if (changed.count === 0)
        throw new NotFoundException({
          code: 'circle_not_found',
          message: 'This circle was not found.',
        });
      if (rest.requiresApproval !== false) return;
      // Nobody is left waiting at a door that stands open.
      const waiting = await tx.communityMember.updateMany({
        where: { communityId: circleId, status: 'REQUESTED' },
        data: { status: 'ACTIVE', joinedAt: new Date() },
      });
      if (waiting.count > 0)
        await tx.community.update({
          where: { id: circleId },
          data: { memberCount: { increment: waiting.count } },
          select: { id: true },
        });
    });
    return this.circles.detail(adminId, circleId);
  }

  /** The owner chooses who helps run the circle. Choosing the same again changes nothing. */
  async setRole(
    ownerId: string,
    circleId: string,
    userId: string,
    role: 'ADMIN' | 'MEMBER',
  ): Promise<void> {
    if ((await this.membership.assertAdmin(ownerId, circleId)) !== 'OWNER') throw ownerOnly();
    const member = { communityId: circleId, userId, status: 'ACTIVE' as const };
    const changed = await this.prisma.communityMember.updateMany({
      where: { ...member, role: role === 'ADMIN' ? 'MEMBER' : 'ADMIN' },
      data: { role },
    });
    if (changed.count === 0) {
      if ((await this.prisma.communityMember.count({ where: { ...member, role } })) === 0)
        throw memberNotFound();
      return;
    }
    if (role === 'ADMIN') {
      const { name } = await this.prisma.community.findUniqueOrThrow({
        where: { id: circleId },
        select: { name: true },
      });
      await this.notifications.notifySafely(userId, {
        type: 'circle_admin',
        data: { route: `/circles/${circleId}`, name },
      });
    }
  }

  /** Out, and not back in until somebody who runs the circle allows it. They are not told. */
  async remove(adminId: string, circleId: string, userId: string): Promise<void> {
    const role = await this.membership.assertAdmin(adminId, circleId);
    await this.prisma.$transaction(async (tx) => {
      const removed = await tx.communityMember.updateMany({
        where: {
          communityId: circleId,
          userId,
          status: 'ACTIVE',
          // Those who help cannot remove each other; nobody removes the owner.
          role: { in: role === 'OWNER' ? ['ADMIN', 'MEMBER'] : ['MEMBER'] },
        },
        data: { status: 'BANNED', role: 'MEMBER', joinedAt: new Date() },
      });
      if (removed.count === 0) throw memberNotFound();
      await tx.community.update({
        where: { id: circleId },
        data: { memberCount: { decrement: 1 } },
        select: { id: true },
      });
    });
  }

  /** They may join again, like anybody else. */
  async letBack(adminId: string, circleId: string, userId: string): Promise<void> {
    await this.membership.assertAdmin(adminId, circleId);
    const allowed = await this.prisma.communityMember.updateMany({
      where: { communityId: circleId, userId, status: 'BANNED' },
      data: { status: 'LEFT' },
    });
    if (allowed.count === 0) throw memberNotFound();
  }
}
