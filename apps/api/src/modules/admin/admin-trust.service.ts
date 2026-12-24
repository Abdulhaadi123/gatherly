import { ConflictException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { type CursorQuery, cursorArgs, toPage } from '../../common/pagination/pagination.js';
import type { ReviewStatus } from '../../generated/prisma/enums.js';
import { Mailer, pickLanguage } from '../../infrastructure/mail/mailer.js';
import { PrismaService } from '../../infrastructure/prisma/prisma.service.js';
import { ObjectStorage } from '../../infrastructure/storage/object-storage.js';
import { NotificationsService } from '../notifications/notifications.service.js';
import { AdminUsersService } from './admin-users.service.js';
import { AuditService } from './audit.service.js';

interface Actor {
  adminId: string;
  ip?: string;
}

type Query = CursorQuery & { status: ReviewStatus };

const PHOTO_CHANGED = 'Your main photo changed after the selfie was taken.';
const personSelect = { id: true, displayName: true, email: true } as const;

/** The review queues of Phase 6: selfies to compare and suspensions to look at again. */
@Injectable()
export class AdminTrustService {
  private readonly logger = new Logger(AdminTrustService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: ObjectStorage,
    private readonly audit: AuditService,
    private readonly users: AdminUsersService,
    private readonly notifications: NotificationsService,
    private readonly mailer: Mailer,
  ) {}

  // ── Face checks ────────────────────────────────────────────────────────────────

  async faceChecks(query: Query) {
    const rows = await this.prisma.faceVerification.findMany({
      where: { status: query.status },
      include: {
        user: {
          select: {
            ...personSelect,
            photos: { where: { isMain: true }, select: { id: true, key: true } },
          },
        },
      },
      // Whoever has waited longest comes first.
      ...cursorArgs(query, [{ id: query.status === 'PENDING' ? 'asc' : 'desc' }]),
    });
    const page = toPage(rows, query.limit);
    const items = await Promise.all(
      page.items.map(async (row) => {
        const main = row.user.photos[0];
        return {
          id: row.id,
          status: row.status,
          reason: row.reason,
          createdAt: row.createdAt.toISOString(),
          user: { id: row.user.id, displayName: row.user.displayName, email: row.user.email },
          photoUrl: main ? await this.storage.createDownloadUrl(main.key) : null,
          selfieUrl: row.selfieKey ? await this.storage.createDownloadUrl(row.selfieKey) : null,
          photoChanged: row.status === 'PENDING' && main?.id !== row.photoId,
        };
      }),
    );
    return { items, nextCursor: page.nextCursor };
  }

  /** Same person: the verified tick goes on their profile. */
  async approveFaceCheck(actor: Actor, id: string) {
    const check = await this.pendingCheck(id);
    const approved = await this.prisma.$transaction(async (tx) => {
      // The lock makes a change of main photo happen wholly before or wholly after this.
      await tx.$queryRaw`SELECT 1 FROM "users" WHERE "id" = ${check.userId}::uuid FOR UPDATE`;
      const main = await tx.userPhoto.findFirst({
        where: { userId: check.userId, isMain: true },
        select: { id: true },
      });
      if (main?.id !== check.photoId) return false;
      await this.decide(tx, id, { status: 'APPROVED', adminId: actor.adminId });
      await tx.user.update({
        where: { id: check.userId },
        data: { isPhotoVerified: true, photoVerifiedAt: new Date() },
        select: { id: true },
      });
      await this.audit.entry(
        {
          adminId: actor.adminId,
          action: 'face_check.approve',
          entityType: 'user',
          entityId: check.userId,
          ip: actor.ip,
        },
        tx,
      );
      return true;
    });
    if (!approved) {
      await this.rejectFaceCheck(actor, id, PHOTO_CHANGED);
      throw new ConflictException({
        code: 'photo_changed',
        message: 'Their main photo changed, so this check was closed.',
      });
    }
    this.discard(check.selfieKey);
    await this.notifications.notifySafely(check.userId, {
      type: 'photo_verified',
      data: { route: '/profile' },
    });
    return { id, status: 'APPROVED' as const };
  }

  async rejectFaceCheck(actor: Actor, id: string, reason: string) {
    const check = await this.pendingCheck(id);
    await this.prisma.$transaction(async (tx) => {
      await this.decide(tx, id, { status: 'REJECTED', adminId: actor.adminId, reason });
      await this.audit.entry(
        {
          adminId: actor.adminId,
          action: 'face_check.reject',
          entityType: 'user',
          entityId: check.userId,
          metadata: { reason },
          ip: actor.ip,
        },
        tx,
      );
    });
    this.discard(check.selfieKey);
    await this.notifications.notifySafely(check.userId, {
      type: 'photo_verification_rejected',
      body: reason,
      data: { route: '/verify' },
    });
    return { id, status: 'REJECTED' as const };
  }

  // ── Appeals ────────────────────────────────────────────────────────────────────

  async appeals(query: Query) {
    const rows = await this.prisma.appeal.findMany({
      where: { status: query.status },
      include: { user: { select: { ...personSelect, status: true, statusReason: true } } },
      ...cursorArgs(query, [{ id: query.status === 'PENDING' ? 'asc' : 'desc' }]),
    });
    return toPage(rows, query.limit, (row) => ({
      id: row.id,
      status: row.status,
      message: row.message,
      reply: row.reply,
      createdAt: row.createdAt.toISOString(),
      user: row.user,
    }));
  }

  /** The appeal is upheld: the suspension or ban is lifted. */
  async acceptAppeal(actor: Actor, id: string, reply?: string) {
    const appeal = await this.pendingAppeal(id);
    if (appeal.user.status === 'SUSPENDED' || appeal.user.status === 'BANNED')
      await this.users.restore(actor, appeal.userId, 'Appeal accepted');
    await this.closeAppeal(actor, appeal, 'APPROVED', reply);
    return { id, status: 'APPROVED' as const };
  }

  async rejectAppeal(actor: Actor, id: string, reply: string) {
    const appeal = await this.pendingAppeal(id);
    await this.closeAppeal(actor, appeal, 'REJECTED', reply);
    return { id, status: 'REJECTED' as const };
  }

  // ── Internals ──────────────────────────────────────────────────────────────────

  private async pendingCheck(id: string) {
    const check = await this.prisma.faceVerification.findUnique({
      where: { id },
      select: { userId: true, photoId: true, selfieKey: true, status: true },
    });
    if (!check)
      throw new NotFoundException({ code: 'check_not_found', message: 'Check not found.' });
    if (check.status !== 'PENDING') throw this.alreadyDecided();
    return check;
  }

  private async decide(
    tx: Pick<PrismaService, 'faceVerification'>,
    id: string,
    to: { status: 'APPROVED' | 'REJECTED'; adminId: string; reason?: string },
  ) {
    // Only one moderator can decide a check, even if two click at once.
    const decided = await tx.faceVerification.updateMany({
      where: { id, status: 'PENDING' },
      data: {
        status: to.status,
        reason: to.reason ?? null,
        reviewedById: to.adminId,
        reviewedAt: new Date(),
        selfieKey: null,
      },
    });
    if (decided.count === 0) throw this.alreadyDecided();
  }

  private async pendingAppeal(id: string) {
    const appeal = await this.prisma.appeal.findUnique({
      where: { id },
      include: { user: { select: { status: true, email: true, language: true } } },
    });
    if (!appeal)
      throw new NotFoundException({ code: 'appeal_not_found', message: 'Appeal not found.' });
    if (appeal.status !== 'PENDING') throw this.alreadyDecided();
    return appeal;
  }

  private async closeAppeal(
    actor: Actor,
    appeal: { id: string; userId: string; user: { email: string; language: string } },
    status: 'APPROVED' | 'REJECTED',
    reply?: string,
  ) {
    await this.prisma.$transaction(async (tx) => {
      const closed = await tx.appeal.updateMany({
        where: { id: appeal.id, status: 'PENDING' },
        data: {
          status,
          reply: reply || null,
          reviewedById: actor.adminId,
          reviewedAt: new Date(),
        },
      });
      if (closed.count === 0) throw this.alreadyDecided();
      await this.audit.entry(
        {
          adminId: actor.adminId,
          action: status === 'APPROVED' ? 'appeal.accept' : 'appeal.reject',
          entityType: 'user',
          entityId: appeal.userId,
          metadata: { reply },
          ip: actor.ip,
        },
        tx,
      );
    });
    // They cannot sign in to read a notification, so the answer goes by email.
    const text = appealEmail(status, reply);
    try {
      await this.mailer.send({
        to: appeal.user.email,
        ...pickLanguage(appeal.user.language, text),
      });
    } catch (error) {
      this.logger.warn(`Appeal answer not sent to ${appeal.userId}: ${String(error)}`);
    }
  }

  private discard(key: string | null) {
    if (!key) return;
    this.storage
      .delete(key)
      .catch((error: unknown) => this.logger.warn(`Could not delete ${key}: ${String(error)}`));
  }

  private alreadyDecided() {
    return new ConflictException({
      code: 'already_decided',
      message: 'Somebody has already decided this.',
    });
  }
}

function appealEmail(status: 'APPROVED' | 'REJECTED', reply?: string) {
  const note = reply ? `\n\n${reply}` : '';
  return status === 'APPROVED'
    ? {
        en: {
          subject: 'Your appeal was accepted',
          text: `Your account is open again. You can sign in as before.${note}`,
        },
        ar: {
          subject: 'تم قبول تظلمك',
          text: `أُعيد فتح حسابك، ويمكنك تسجيل الدخول كالمعتاد.${note}`,
        },
      }
    : {
        en: {
          subject: 'About your appeal',
          text: `We looked at your account again and the decision stays as it is.${note}`,
        },
        ar: {
          subject: 'بخصوص تظلمك',
          text: `راجعنا حسابك مرة أخرى وبقي القرار كما هو.${note}`,
        },
      };
}
