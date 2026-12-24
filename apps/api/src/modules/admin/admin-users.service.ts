import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { cursorArgs, toPage } from '../../common/pagination/pagination.js';
import { contains } from '../../common/prisma/search.js';
import type { Prisma } from '../../generated/prisma/client.js';
import type { UserStatus } from '../../generated/prisma/enums.js';
import { PrismaService } from '../../infrastructure/prisma/prisma.service.js';
import { AccountService } from '../account/account.service.js';
import { BadgesService } from '../badges/badges.service.js';
import { LoungeService } from '../lounge/lounge.service.js';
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
    private readonly account: AccountService,
    private readonly lounge: LoungeService,
    private readonly badges: BadgesService,
  ) {}

  async list(query: { status?: UserStatus; q?: string; cursor?: string; limit: number }) {
    const where: Prisma.UserWhereInput = {
      status: query.status ?? { not: 'DELETED' },
      ...(query.q
        ? {
            OR: [{ displayName: contains(query.q) }, { email: contains(query.q) }],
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
        // Not `_count`: that would count the photos of every member there is, for one page.
        photos: { select: { id: true } },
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
        photoCount: u.photos.length,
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
    const [me, openReports, activeSessions, account, warnings, badges] = await Promise.all([
      this.profile.getMe(userId),
      this.prisma.report.count({
        where: { targetType: 'USER', targetId: userId, status: { in: ['OPEN', 'REVIEWING'] } },
      }),
      this.prisma.session.count({
        where: { userId, revokedAt: null, expiresAt: { gt: new Date() } },
      }),
      this.prisma.user.findUniqueOrThrow({
        where: { id: userId },
        select: {
          tier: true,
          mutedUntil: true,
          referredBy: { select: { owner: { select: { id: true, displayName: true } } } },
        },
      }),
      this.prisma.adminAuditLog.count({
        where: { entityType: 'user', entityId: userId, action: 'user.warn' },
      }),
      this.badges.of(userId),
    ]);
    return {
      ...me,
      statusReason: exists.statusReason,
      createdAt: exists.createdAt.toISOString(),
      lastActiveAt: exists.lastActiveAt?.toISOString() ?? null,
      approvedAt: exists.approvedAt?.toISOString() ?? null,
      openReports,
      activeSessions,
      tier: account.tier,
      mutedUntil:
        account.mutedUntil && account.mutedUntil > new Date()
          ? account.mutedUntil.toISOString()
          : null,
      warnings,
      invitedBy: account.referredBy?.owner ?? null,
      badges,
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
      await this.badges.welcome(userId, tx);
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
    await this.lounge.settle(userId);
    await this.notifications.notifySafely(userId, {
      type: 'profile_approved',
      data: { route: '/home' },
    });
    return { id: userId, status: 'ACTIVE' as const };
  }

  /** One after the other, each with its own audit line; one that fails does not stop the rest. */
  async approveMany(actor: Actor, ids: string[]) {
    const approved: string[] = [];
    const skipped: string[] = [];
    for (const id of new Set(ids)) {
      try {
        await this.approve(actor, id);
        approved.push(id);
      } catch (error) {
        if (!(error instanceof ConflictException)) throw error;
        skipped.push(id);
      }
    }
    return { approved, skipped };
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

  /**
   * Deletes the account of somebody who can no longer use the app and asked by mail. The address they
   * wrote from has to be typed in, so that the wrong person is not erased: there is no way back.
   */
  async erase(actor: Actor, userId: string, body: { email: string; reason: string }) {
    const user = await this.prisma.user.findFirst({
      where: { id: userId, status: { not: 'DELETED' } },
      select: { email: true },
    });
    if (!user) throw new NotFoundException({ code: 'user_not_found', message: 'User not found.' });
    if (user.email !== body.email)
      throw new ConflictException({
        code: 'email_mismatch',
        message: 'This account has another email address.',
      });
    // Written first: the deletion takes several steps, and who started it must be known if one fails.
    await this.audit.entry({
      adminId: actor.adminId,
      action: 'user.erase',
      entityType: 'user',
      entityId: userId,
      metadata: { reason: body.reason },
      ip: actor.ip,
    });
    await this.account.erase(userId);
  }

  /** A telling-off: the person reads the reason, nothing else changes. */
  async warn(actor: Actor, userId: string, reason: string) {
    const user = await this.standing(userId);
    await this.audit.entry({
      adminId: actor.adminId,
      action: 'user.warn',
      entityType: 'user',
      entityId: userId,
      metadata: { reason },
      ip: actor.ip,
    });
    await this.notifications.notifySafely(userId, {
      type: 'account_warning',
      body: reason,
      data: { route: '/notifications' },
    });
    return { id: userId, status: user.status };
  }

  /** They can still read, but cannot post, comment or send messages for `hours`. */
  async mute(actor: Actor, userId: string, hours: number, reason: string) {
    const user = await this.standing(userId);
    const until = new Date(Date.now() + hours * 3_600_000);
    await this.prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: userId },
        data: { mutedUntil: until },
        select: { id: true },
      });
      await this.audit.entry(
        {
          adminId: actor.adminId,
          action: 'user.mute',
          entityType: 'user',
          entityId: userId,
          metadata: { reason, until: until.toISOString() },
          ip: actor.ip,
        },
        tx,
      );
    });
    await this.states.invalidate(userId);
    await this.notifications.notifySafely(userId, {
      type: 'account_muted',
      body: reason,
      data: { route: '/notifications', until: until.toISOString() },
    });
    return { id: userId, status: user.status };
  }

  async unmute(actor: Actor, userId: string) {
    const user = await this.standing(userId);
    await this.prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: userId },
        data: { mutedUntil: null },
        select: { id: true },
      });
      await this.audit.entry(
        {
          adminId: actor.adminId,
          action: 'user.unmute',
          entityType: 'user',
          entityId: userId,
          ip: actor.ip,
        },
        tx,
      );
    });
    await this.states.invalidate(userId);
    return { id: userId, status: user.status };
  }

  async setTier(actor: Actor, userId: string, tier: number) {
    const user = await this.standing(userId);
    await this.prisma.$transaction(async (tx) => {
      await tx.user.update({ where: { id: userId }, data: { tier }, select: { id: true } });
      await this.audit.entry(
        {
          adminId: actor.adminId,
          action: 'user.tier',
          entityType: 'user',
          entityId: userId,
          metadata: { tier },
          ip: actor.ip,
        },
        tx,
      );
    });
    return { id: userId, status: user.status };
  }

  /** The "Moderator" badge. It says who looks after the community; it opens nothing in here. */
  async setModerator(actor: Actor, userId: string, on: boolean) {
    const user = await this.standing(userId);
    await this.prisma.$transaction(async (tx) => {
      if (on) await this.badges.give(userId, 'MODERATOR', tx);
      else await this.badges.take(userId, 'MODERATOR', tx);
      await this.audit.entry(
        {
          adminId: actor.adminId,
          action: 'user.moderator_badge',
          entityType: 'user',
          entityId: userId,
          metadata: { on },
          ip: actor.ip,
        },
        tx,
      );
    });
    return { id: userId, status: user.status };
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

  private async standing(userId: string) {
    const user = await this.prisma.user.findFirst({
      where: { id: userId, status: { not: 'DELETED' } },
      select: { status: true },
    });
    if (!user) throw new NotFoundException({ code: 'user_not_found', message: 'User not found.' });
    return user;
  }

  private wrongState(): ConflictException {
    return new ConflictException({
      code: 'invalid_state',
      message: 'This account is not in a state where that can be done.',
    });
  }
}
