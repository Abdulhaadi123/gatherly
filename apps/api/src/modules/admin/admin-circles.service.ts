import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { cursorArgs, toPage } from '../../common/pagination/pagination.js';
import { PrismaService } from '../../infrastructure/prisma/prisma.service.js';
import { NotificationsService } from '../notifications/notifications.service.js';
import { ImageUploadsService } from '../uploads/image-uploads.service.js';
import { AuditService } from './audit.service.js';

interface Actor {
  adminId: string;
  ip?: string;
}
type Status = 'PENDING' | 'APPROVED' | 'REJECTED' | 'ARCHIVED';

/** The circle review queue: new circles wait here until an admin lets them go live. */
@Injectable()
export class AdminCirclesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly notifications: NotificationsService,
    private readonly uploads: ImageUploadsService,
  ) {}

  async list(query: { status: Status; cursor?: string; limit: number }) {
    const rows = await this.prisma.community.findMany({
      where: { status: query.status },
      include: {
        city: { select: { name: true } },
        createdBy: { select: { id: true, displayName: true, email: true } },
        skill: { select: { nameEn: true } },
      },
      // Oldest first for the queue (first come, first reviewed); the rest newest first.
      ...cursorArgs(query, query.status === 'PENDING' ? [{ id: 'asc' }] : [{ id: 'desc' }]),
    });
    const page = toPage(rows, query.limit);
    return {
      items: await Promise.all(
        page.items.map(async (c) => ({
          id: c.id,
          name: c.name,
          description: c.description,
          category: c.category,
          skill: c.skill?.nameEn ?? null,
          city: c.city.name,
          coverUrl: await this.uploads.url(c.coverKey),
          showCreator: c.showCreator,
          requiresApproval: c.requiresApproval,
          status: c.status,
          memberCount: c.memberCount,
          reviewNote: c.reviewNote,
          createdBy: {
            id: c.createdBy.id,
            displayName: c.createdBy.displayName,
            email: c.createdBy.email,
          },
          createdAt: c.createdAt.toISOString(),
        })),
      ),
      nextCursor: page.nextCursor,
    };
  }

  /** Approve (optionally making it "request to join") or reject a circle that is waiting. */
  async decide(
    actor: Actor,
    circleId: string,
    decision: 'approve' | 'reject',
    options: { reason?: string; requiresApproval?: boolean },
  ) {
    const circle = await this.prisma.community.findUnique({
      where: { id: circleId },
      select: { id: true, name: true, createdById: true },
    });
    if (!circle)
      throw new NotFoundException({ code: 'circle_not_found', message: 'Circle not found.' });

    const status = decision === 'approve' ? 'APPROVED' : 'REJECTED';
    await this.prisma.$transaction(async (tx) => {
      // Only one admin can decide a waiting circle, even if two click at once.
      const decided = await tx.community.updateMany({
        where: { id: circleId, status: 'PENDING' },
        data: {
          status,
          reviewedById: actor.adminId,
          reviewNote: options.reason ?? null,
          approvedAt: decision === 'approve' ? new Date() : null,
          ...(decision === 'approve' && options.requiresApproval !== undefined
            ? { requiresApproval: options.requiresApproval }
            : {}),
        },
      });
      if (decided.count === 0)
        throw new ConflictException({
          code: 'already_decided',
          message: 'This circle was already decided.',
        });
      await this.audit.entry(
        {
          adminId: actor.adminId,
          action: `circle.${decision}`,
          entityType: 'circle',
          entityId: circleId,
          metadata: {
            name: circle.name,
            reason: options.reason,
            requiresApproval: options.requiresApproval,
          },
          ip: actor.ip,
        },
        tx,
      );
    });

    await this.notifications.notifySafely(circle.createdById, {
      type: decision === 'approve' ? 'circle_approved' : 'circle_rejected',
      // The wording comes from the app (in the person's language); only an admin's own reason travels as text.
      body: decision === 'reject' ? options.reason : undefined,
      data: { route: `/circles/${circleId}`, name: circle.name },
    });
    return { id: circleId, status: status as Status };
  }

  /** Take a live circle down (it keeps its data; people no longer see it). */
  async archive(actor: Actor, circleId: string, reason?: string) {
    await this.prisma.$transaction(async (tx) => {
      const done = await tx.community.updateMany({
        where: { id: circleId, status: 'APPROVED' },
        data: { status: 'ARCHIVED', reviewedById: actor.adminId, reviewNote: reason ?? null },
      });
      if (done.count === 0)
        throw new ConflictException({
          code: 'not_live',
          message: 'Only a live circle can be archived.',
        });
      await this.audit.entry(
        {
          adminId: actor.adminId,
          action: 'circle.archive',
          entityType: 'circle',
          entityId: circleId,
          metadata: { reason },
          ip: actor.ip,
        },
        tx,
      );
    });
    return { id: circleId, status: 'ARCHIVED' as Status };
  }
}
