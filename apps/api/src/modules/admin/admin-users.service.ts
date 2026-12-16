import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { cursorArgs, toPage } from '../../common/pagination/pagination.js';
import type { Prisma } from '../../generated/prisma/client.js';
import type { UserStatus } from '../../generated/prisma/enums.js';
import { PrismaService } from '../../infrastructure/prisma/prisma.service.js';
import { NotificationsService } from '../notifications/notifications.service.js';
import { ProfileService } from '../profile/profile.service.js';
import { TokenService } from '../auth/token.service.js';
import { UserStateService } from '../auth/user-state.service.js';
import { AuditService } from './audit.service.js';

interface Actor {
  adminId: string;
  ip?: string;
}

@Injectable()
export class AdminUsersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly profile: ProfileService,
    private readonly audit: AuditService,
    private readonly states: UserStateService,
    private readonly tokens: TokenService,
    private readonly notifications: NotificationsService,
  ) {}

  async list(query: { status?: UserStatus; q?: string; cursor?: string; limit: number }) {
    const where: Prisma.UserWhereInput = {
      status: query.status ?? { not: 'DELETED' },
      ...(query.q
        ? {
            OR: [
              { displayName: { contains: query.q, mode: 'insensitive' } },
              { email: { contains: query.q, mode: 'insensitive' } },
            ],
          }
        : {}),
    };
    const rows = await this.prisma.user.findMany({
      where,
      select: {
        id: true,
        displayName: true,
        email: true,
        status: true,
        profileCompletion: true,
        emailVerifiedAt: true,
        onboardingCompletedAt: true,
        createdAt: true,
        city: { select: { name: true } },
        _count: { select: { photos: true } },
      },
      ...cursorArgs({ cursor: query.cursor, limit: query.limit }),
    });
    const page = toPage(rows, query.limit);

    // One grouped query for the whole page, instead of one count per row.
    const reports = await this.prisma.report.groupBy({
      by: ['targetId'],
      where: {
        targetType: 'USER',
        targetId: { in: page.items.map((u) => u.id) },
        status: { in: ['OPEN', 'REVIEWING'] },
      },
      _count: { _all: true },
    });
    const openReports = new Map(reports.map((r) => [r.targetId, r._count._all]));

    return {
      items: page.items.map((u) => ({
        id: u.id,
        displayName: u.displayName,
        email: u.email,
        status: u.status,
        city: u.city?.name ?? null,
        profileCompletion: u.profileCompletion,
        emailVerified: u.emailVerifiedAt !== null,
        onboardingCompleted: u.onboardingCompletedAt !== null,
        photoCount: u._count.photos,
        openReports: openReports.get(u.id) ?? 0,
        createdAt: u.createdAt.toISOString(),
      })),
      nextCursor: page.nextCursor,
    };
  }

  async detail(userId: string) {
    const exists = await this.prisma.user.findFirst({
      where: { id: userId, status: { not: 'DELETED' } },
      select: { statusReason: true, createdAt: true, lastActiveAt: true, approvedAt: true },
    });
    if (!exists)
      throw new NotFoundException({ code: 'user_not_found', message: 'User not found.' });
    const [me, openReports, activeSessions] = await Promise.all([
      this.profile.getMe(userId),
      this.prisma.report.count({
        where: { targetType: 'USER', targetId: userId, status: { in: ['OPEN', 'REVIEWING'] } },
      }),
      this.prisma.session.count({
        where: { userId, revokedAt: null, expiresAt: { gt: new Date() } },
      }),
    ]);
    return {
      ...me,
      statusReason: exists.statusReason,
      createdAt: exists.createdAt.toISOString(),
      lastActiveAt: exists.lastActiveAt?.toISOString() ?? null,
      approvedAt: exists.approvedAt?.toISOString() ?? null,
      openReports,
      activeSessions,
    };
  }

  /** Profile looks good: the person gets in and their photos go live. */
  async approve(actor: Actor, userId: string) {
    await this.prisma.$transaction(async (tx) => {
      const moved = await tx.user.updateMany({
        where: { id: userId, status: 'PENDING_APPROVAL', onboardingCompletedAt: { not: null } },
        data: {
          status: 'ACTIVE',
          approvedAt: new Date(),
          approvedById: actor.adminId,
          statusReason: null,
        },
      });
      if (moved.count === 0) {
        // Still pending but not sent for review: say so, so the admin knows to wait rather than retry.
        const pending = await tx.user.count({ where: { id: userId, status: 'PENDING_APPROVAL' } });
        if (pending > 0)
          throw new ConflictException({
            code: 'onboarding_incomplete',
            message:
              'They have not finished the sign-up steps yet. Ask them to, or send it back with a note.',
          });
        throw this.wrongState();
      }
      await tx.userPhoto.updateMany({
        where: { userId, status: 'PENDING' },
        data: { status: 'APPROVED' },
      });
      await this.audit.entry(
        {
          adminId: actor.adminId,
          action: 'user.approve',
          entityType: 'user',
          entityId: userId,
          ip: actor.ip,
        },
        tx,
      );
    });
    await this.states.invalidate(userId);
    await this.notifications.notifySafely(userId, {
      type: 'profile_approved',
      data: { route: '/home' },
    });
    return { id: userId, status: 'ACTIVE' as const };
  }

  /** The profile needs work: stays pending, the person is told why. */
  async requestChanges(actor: Actor, userId: string, reason: string) {
    await this.prisma.$transaction(async (tx) => {
      const moved = await tx.user.updateMany({
        where: { id: userId, status: 'PENDING_APPROVAL' },
        data: { statusReason: reason },
      });
      if (moved.count === 0) throw this.wrongState();
      await this.audit.entry(
        {
          adminId: actor.adminId,
          action: 'user.request_changes',
          entityType: 'user',
          entityId: userId,
          metadata: { reason },
          ip: actor.ip,
        },
        tx,
      );
    });
    await this.notifications.notifySafely(userId, {
      type: 'profile_changes_requested',
      body: reason,
      data: { route: '/profile/edit' },
    });
    return { id: userId, status: 'PENDING_APPROVAL' as const };
  }

  suspend(actor: Actor, userId: string, reason: string) {
    return this.moderate(
      actor,
      userId,
      ['ACTIVE', 'PENDING_APPROVAL'],
      'SUSPENDED',
      'user.suspend',
      reason,
    );
  }

  ban(actor: Actor, userId: string, reason: string) {
    return this.moderate(
      actor,
      userId,
      ['ACTIVE', 'PENDING_APPROVAL', 'SUSPENDED', 'DEACTIVATED'],
      'BANNED',
      'user.ban',
      reason,
    );
  }

  /** Lifts a suspension or ban. Someone who was never approved goes back to the approval queue. */
  async restore(actor: Actor, userId: string, reason?: string) {
    const user = await this.prisma.user.findFirst({
      where: { id: userId, status: { in: ['SUSPENDED', 'BANNED'] } },
      select: { approvedAt: true },
    });
    if (!user) throw this.wrongState();
    const status: UserStatus = user.approvedAt ? 'ACTIVE' : 'PENDING_APPROVAL';
    await this.prisma.$transaction(async (tx) => {
      const moved = await tx.user.updateMany({
        where: { id: userId, status: { in: ['SUSPENDED', 'BANNED'] } },
        data: { status, statusReason: null },
      });
      if (moved.count === 0) throw this.wrongState();
      await this.audit.entry(
        {
          adminId: actor.adminId,
          action: 'user.restore',
          entityType: 'user',
          entityId: userId,
          metadata: { reason, to: status },
          ip: actor.ip,
        },
        tx,
      );
    });
    await this.states.invalidate(userId);
    return { id: userId, status };
  }

  // ── Internals ──────────────────────────────────────────────────────────────────

  private async moderate(
    actor: Actor,
    userId: string,
    from: UserStatus[],
    to: UserStatus,
    action: string,
    reason: string,
  ) {
    await this.prisma.$transaction(async (tx) => {
      const moved = await tx.user.updateMany({
        where: { id: userId, status: { in: from } },
        data: { status: to, statusReason: reason },
      });
      if (moved.count === 0) throw this.wrongState();
      await this.audit.entry(
        {
          adminId: actor.adminId,
          action,
          entityType: 'user',
          entityId: userId,
          metadata: { reason },
          ip: actor.ip,
        },
        tx,
      );
    });
    // Out of every device, and out of the status cache, on the very next request.
    await this.tokens.revokeAllSessions(userId);
    await this.states.invalidate(userId);
    return { id: userId, status: to };
  }

  private wrongState(): ConflictException {
    return new ConflictException({
      code: 'invalid_state',
      message: 'This account is not in a state where that can be done.',
    });
  }
}
