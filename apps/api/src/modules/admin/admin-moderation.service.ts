import { BadRequestException, ConflictException, Injectable } from '@nestjs/common';
import type { Prisma } from '../../generated/prisma/client.js';
import { PrismaService } from '../../infrastructure/prisma/prisma.service.js';
import { AuditService } from './audit.service.js';
import { openRefunds } from '../events/cancel-event.js';
import { removeReplies } from '../posts/comment-thread.js';

interface Actor {
  adminId: string;
  ip?: string;
}

/** What a reported post, comment or plan says, for the moderator who has to judge it. */
export interface ReportedContent {
  text: string;
  /** Moderators see the author even when the public does not. */
  author: { id: string; displayName: string };
  anonymous: boolean;
  removed: boolean;
}

const author = { select: { id: true, displayName: true } } as const;

/** Reading and taking down the content that people report. */
@Injectable()
export class AdminModerationService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  /** The content behind a page of reports: at most one query per kind, whatever the page size. */
  async contentFor(
    reports: { targetType: string; targetId: string }[],
  ): Promise<Map<string, ReportedContent>> {
    const idsOf = (type: string) =>
      reports.filter((r) => r.targetType === type).map((r) => r.targetId);
    const [postIds, commentIds, planIds] = [idsOf('POST'), idsOf('COMMENT'), idsOf('PLAN')];

    const eventIds = idsOf('EVENT');
    const messageIds = idsOf('MESSAGE');

    const [posts, comments, plans, events, messages] = await Promise.all([
      postIds.length === 0
        ? []
        : this.prisma.post.findMany({
            where: { id: { in: postIds } },
            select: { id: true, body: true, isAnonymous: true, deletedAt: true, author },
          }),
      commentIds.length === 0
        ? []
        : this.prisma.comment.findMany({
            where: { id: { in: commentIds } },
            select: { id: true, body: true, isAnonymous: true, deletedAt: true, author },
          }),
      planIds.length === 0
        ? []
        : this.prisma.plan.findMany({
            where: { id: { in: planIds } },
            select: { id: true, title: true, status: true, author },
          }),
      eventIds.length === 0
        ? []
        : this.prisma.event.findMany({
            where: { id: { in: eventIds } },
            select: { id: true, title: true, status: true, host: author },
          }),
      messageIds.length === 0
        ? []
        : this.prisma.message.findMany({
            where: { id: { in: messageIds } },
            select: { id: true, body: true, deletedAt: true, sender: author },
          }),
    ]);

    const found = new Map<string, ReportedContent>();
    for (const row of [...posts, ...comments])
      found.set(row.id, {
        text: row.body,
        author: row.author,
        anonymous: row.isAnonymous,
        removed: row.deletedAt !== null,
      });
    for (const row of plans)
      found.set(row.id, {
        text: row.title,
        author: row.author,
        anonymous: false,
        removed: row.status === 'CANCELLED',
      });
    for (const row of events)
      if (row.host)
        found.set(row.id, {
          text: row.title,
          author: row.host,
          anonymous: false,
          removed: row.status === 'CANCELLED',
        });
    for (const row of messages)
      if (row.sender)
        found.set(row.id, {
          text: row.body ?? '(picture or voice note)',
          author: row.sender,
          anonymous: false,
          removed: row.deletedAt !== null,
        });
    return found;
  }

  /**
   * Removes the reported thing and closes every open report about it, together with the audit
   * entry, in one transaction.
   */
  async takeDown(actor: Actor, reportId: string, resolution?: string) {
    await this.prisma.$transaction(async (tx) => {
      const report = await tx.report.findFirst({
        where: { id: reportId, status: { in: ['OPEN', 'REVIEWING'] } },
        select: { targetType: true, targetId: true },
      });
      if (!report)
        throw new ConflictException({
          code: 'already_resolved',
          message: 'This report is already closed (or does not exist).',
        });

      await this.remove(tx, report.targetType, report.targetId);
      await tx.report.updateMany({
        where: {
          targetType: report.targetType,
          targetId: report.targetId,
          status: { in: ['OPEN', 'REVIEWING'] },
        },
        data: {
          status: 'ACTIONED',
          resolution: resolution ?? null,
          handledById: actor.adminId,
          resolvedAt: new Date(),
        },
      });
      await this.audit.entry(
        {
          adminId: actor.adminId,
          action: 'content.take_down',
          entityType: report.targetType.toLowerCase(),
          entityId: report.targetId,
          metadata: { reportId, resolution },
          ip: actor.ip,
        },
        tx,
      );
    });
    return { id: reportId, status: 'ACTIONED' as const };
  }

  private async remove(tx: Prisma.TransactionClient, type: string, id: string): Promise<void> {
    switch (type) {
      case 'POST':
        await tx.post.updateMany({
          where: { id, deletedAt: null },
          data: { deletedAt: new Date() },
        });
        return;
      case 'COMMENT': {
        const removed = await tx.comment.updateMany({
          where: { id, deletedAt: null },
          data: { deletedAt: new Date() },
        });
        if (removed.count === 1) {
          const { postId } = await tx.comment.findUniqueOrThrow({
            where: { id },
            select: { postId: true },
          });
          await removeReplies(tx, id, postId);
        }
        return;
      }
      case 'EVENT': {
        const stopped = await tx.event.updateMany({
          where: { id, status: 'PUBLISHED' },
          data: { status: 'CANCELLED' },
        });
        if (stopped.count === 1) await openRefunds(tx, id);
        return;
      }
      case 'MESSAGE':
        await tx.message.updateMany({
          where: { id, deletedAt: null },
          data: { deletedAt: new Date() },
        });
        return;
      case 'PLAN':
        await tx.plan.updateMany({
          where: { id, status: 'ACTIVE' },
          data: { status: 'CANCELLED' },
        });
        return;
      default:
        throw new BadRequestException({
          code: 'cannot_take_down',
          message: 'This kind of report has nothing to take down. Act on the person instead.',
        });
    }
  }
}
