import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { cursorArgs, toPage } from '../../common/pagination/pagination.js';
import { PrismaService } from '../../infrastructure/prisma/prisma.service.js';
import { NotificationsService } from '../notifications/notifications.service.js';
import { AdminModerationService } from './admin-moderation.service.js';
import { AuditService } from './audit.service.js';

interface Actor {
  adminId: string;
  ip?: string;
}
interface Page {
  cursor?: string;
  limit: number;
}

/** The two review queues admins work through: name/gender change requests and user reports. */
@Injectable()
export class AdminQueuesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly notifications: NotificationsService,
    private readonly moderation: AdminModerationService,
  ) {}

  // ── Name and gender requests ────────────────────────────────────────────────────

  async listRequests(query: Page & { status: 'PENDING' | 'APPROVED' | 'REJECTED' }) {
    const rows = await this.prisma.profileChangeRequest.findMany({
      where: { status: query.status },
      include: { user: { select: { id: true, displayName: true, email: true, gender: true } } },
      ...cursorArgs(query),
    });
    return toPage(rows, query.limit, (r) => ({
      id: r.id,
      field: r.field,
      currentValue: r.field === 'NAME' ? r.user.displayName : r.user.gender,
      newValue: r.newValue,
      status: r.status,
      reason: r.reason,
      user: { id: r.user.id, displayName: r.user.displayName, email: r.user.email },
      createdAt: r.createdAt.toISOString(),
    }));
  }

  async decideRequest(
    actor: Actor,
    requestId: string,
    decision: 'approve' | 'reject',
    reason?: string,
  ) {
    const request = await this.prisma.profileChangeRequest.findUnique({ where: { id: requestId } });
    if (!request)
      throw new NotFoundException({ code: 'request_not_found', message: 'Request not found.' });

    const status = decision === 'approve' ? 'APPROVED' : 'REJECTED';
    await this.prisma.$transaction(async (tx) => {
      // Only one admin can decide a pending request, even if two click at once.
      const decided = await tx.profileChangeRequest.updateMany({
        where: { id: requestId, status: 'PENDING' },
        data: {
          status,
          reason: reason ?? null,
          reviewedById: actor.adminId,
          reviewedAt: new Date(),
        },
      });
      if (decided.count === 0)
        throw new ConflictException({
          code: 'already_decided',
          message: 'This request was already decided.',
        });

      if (decision === 'approve') {
        await tx.user.update({
          where: { id: request.userId },
          data:
            request.field === 'NAME'
              ? { displayName: request.newValue }
              : { gender: request.newValue as 'MALE' | 'FEMALE' | 'OTHER' },
          select: { id: true },
        });
      }
      await this.audit.entry(
        {
          adminId: actor.adminId,
          action: `change_request.${decision}`,
          entityType: 'change_request',
          entityId: requestId,
          metadata: { field: request.field, newValue: request.newValue, reason },
          ip: actor.ip,
        },
        tx,
      );
    });

    await this.notifications.notifySafely(request.userId, {
      type: decision === 'approve' ? 'change_request_approved' : 'change_request_rejected',
      body: reason,
      data: { route: '/profile' },
    });
    return { id: requestId, status };
  }

  // ── Reports ─────────────────────────────────────────────────────────────────────

  async listReports(query: Page & { status: 'OPEN' | 'REVIEWING' | 'ACTIONED' | 'DISMISSED' }) {
    const rows = await this.prisma.report.findMany({
      where: { status: query.status },
      include: { reporter: { select: { id: true, displayName: true } } },
      ...cursorArgs(query),
    });
    // Reports point at many kinds of thing; names are looked up in one query for the user reports on the page.
    const userIds = rows.filter((r) => r.targetType === 'USER').map((r) => r.targetId);
    const names = new Map(
      (
        await this.prisma.user.findMany({
          where: { id: { in: userIds } },
          select: { id: true, displayName: true },
        })
      ).map((u) => [u.id, u.displayName]),
    );
    const content = await this.moderation.contentFor(rows);
    return toPage(rows, query.limit, (r) => ({
      id: r.id,
      content: content.get(r.targetId) ?? null,
      targetType: r.targetType,
      targetId: r.targetId,
      targetName: names.get(r.targetId) ?? null,
      reason: r.reason,
      details: r.details,
      status: r.status,
      resolution: r.resolution,
      reporter: r.reporter,
      createdAt: r.createdAt.toISOString(),
    }));
  }

  async resolveReport(
    actor: Actor,
    reportId: string,
    status: 'REVIEWING' | 'ACTIONED' | 'DISMISSED',
    resolution?: string,
  ) {
    const done = status !== 'REVIEWING';
    await this.prisma.$transaction(async (tx) => {
      const updated = await tx.report.updateMany({
        where: { id: reportId, status: { in: ['OPEN', 'REVIEWING'] } },
        data: {
          status,
          resolution: resolution ?? null,
          handledById: actor.adminId,
          resolvedAt: done ? new Date() : null,
        },
      });
      if (updated.count === 0)
        throw new ConflictException({
          code: 'already_resolved',
          message: 'This report is already closed (or does not exist).',
        });
      await this.audit.entry(
        {
          adminId: actor.adminId,
          action: `report.${status.toLowerCase()}`,
          entityType: 'report',
          entityId: reportId,
          metadata: { resolution },
          ip: actor.ip,
        },
        tx,
      );
    });
    return { id: reportId, status };
  }
}
