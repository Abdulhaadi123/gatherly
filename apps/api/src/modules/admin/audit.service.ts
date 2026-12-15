import { Injectable } from '@nestjs/common';
import { type CursorQuery, cursorArgs, toPage } from '../../common/pagination/pagination.js';
import type { Prisma } from '../../generated/prisma/client.js';
import { PrismaService } from '../../infrastructure/prisma/prisma.service.js';

export interface AuditEntry {
  adminId: string;
  /** user.approve, user.ban, change_request.approve, admin.login ... */
  action: string;
  entityType: string;
  entityId?: string;
  metadata?: Record<string, unknown>;
  ip?: string;
}

/** Who did what, to what, from where. Every admin action writes one row, in the same transaction as the action. */
@Injectable()
export class AuditService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Returns the (un-run) insert so callers can put it in the same `$transaction` as the change it records:
   * the action and its audit row commit together or not at all.
   */
  entry(entry: AuditEntry, client: Prisma.TransactionClient | PrismaService = this.prisma) {
    return client.adminAuditLog.create({
      data: {
        adminId: entry.adminId,
        action: entry.action,
        entityType: entry.entityType,
        entityId: entry.entityId,
        metadata: entry.metadata as Prisma.InputJsonValue | undefined,
        ip: entry.ip,
      },
    });
  }

  async list(query: CursorQuery & { entityType?: string; entityId?: string; adminId?: string }) {
    const rows = await this.prisma.adminAuditLog.findMany({
      where: { entityType: query.entityType, entityId: query.entityId, adminId: query.adminId },
      include: { admin: { select: { id: true, displayName: true } } },
      ...cursorArgs(query),
    });
    return toPage(rows, query.limit, (r) => ({
      id: r.id,
      action: r.action,
      entityType: r.entityType,
      entityId: r.entityId,
      metadata: (r.metadata as Record<string, unknown> | null) ?? null,
      admin: r.admin,
      createdAt: r.createdAt.toISOString(),
    }));
  }
}
