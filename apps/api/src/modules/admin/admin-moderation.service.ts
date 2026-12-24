import { BadRequestException, ConflictException, Injectable } from '@nestjs/common';
import type { Prisma } from '../../generated/prisma/client.js';
import { PrismaService } from '../../infrastructure/prisma/prisma.service.js';
import { ObjectStorage } from '../../infrastructure/storage/object-storage.js';
import { MessagesService } from '../chat/messages.service.js';
import { AuditService } from './audit.service.js';
import { openRefunds } from '../events/cancel-event.js';
import { lockHost, refreshHostRating } from '../events/host-rating.js';
import { removeReplies } from '../comments/comment-target.js';

interface Actor {
  adminId: string;
  ip?: string;
}

/** What a reported post, comment or plan says, for the moderator who has to judge it. */
export interface ReportedContent {
  text: string;
  /** Moderators see the author even when the public does not. */
  author: { id: string; displayName: string } | null;
  anonymous: boolean;
  removed: boolean;
  media: { kind: MediaKind; url: string }[];
}

type MediaKind = 'image' | 'video' | 'audio';
type Stored = { kind: MediaKind; key: string | null };

const MEDIA: Record<string, MediaKind> = { VOICE: 'audio', VIDEO: 'video' };

const author = { select: { id: true, displayName: true } } as const;

/** Reading and taking down the content that people report. */
@Injectable()
export class AdminModerationService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly storage: ObjectStorage,
    private readonly messages: MessagesService,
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
    const reviewIds = idsOf('REVIEW');
    const circleIds = idsOf('COMMUNITY');
    const listingIds = idsOf('LISTING');

    const [posts, comments, plans, events, messages, reviews, circles, listings] =
      await Promise.all([
        postIds.length === 0
          ? []
          : this.prisma.post.findMany({
              where: { id: { in: postIds } },
              select: {
                id: true,
                body: true,
                isAnonymous: true,
                deletedAt: true,
                videoKey: true,
                images: { select: { key: true }, orderBy: { position: 'asc' } },
                author,
              },
            }),
        commentIds.length === 0
          ? []
          : this.prisma.comment.findMany({
              where: { id: { in: commentIds } },
              select: {
                id: true,
                body: true,
                isAnonymous: true,
                deletedAt: true,
                imageKey: true,
                gifUrl: true,
                author,
              },
            }),
        planIds.length === 0
          ? []
          : this.prisma.plan.findMany({
              where: { id: { in: planIds } },
              select: { id: true, title: true, status: true, coverKey: true, author },
            }),
        eventIds.length === 0
          ? []
          : this.prisma.event.findMany({
              where: { id: { in: eventIds } },
              select: { id: true, title: true, status: true, coverKey: true, host: author },
            }),
        messageIds.length === 0
          ? []
          : this.prisma.message.findMany({
              where: { id: { in: messageIds } },
              select: {
                id: true,
                body: true,
                deletedAt: true,
                kind: true,
                mediaKey: true,
                posterKey: true,
                gifUrl: true,
                sender: author,
              },
            }),
        reviewIds.length === 0
          ? []
          : this.prisma.eventReview.findMany({
              where: { id: { in: reviewIds } },
              select: { id: true, rating: true, body: true, reviewer: author },
            }),
        circleIds.length === 0
          ? []
          : this.prisma.community.findMany({
              where: { id: { in: circleIds } },
              select: {
                id: true,
                name: true,
                description: true,
                status: true,
                coverKey: true,
                createdBy: author,
              },
            }),
        listingIds.length === 0
          ? []
          : this.prisma.thriftListing.findMany({
              where: { id: { in: listingIds } },
              select: { id: true, title: true, status: true, photoKey: true, seller: author },
            }),
      ]);

    const found = new Map<string, ReportedContent>();
    const add = async (
      id: string,
      content: Omit<ReportedContent, 'media'>,
      stored: Stored[],
      gif: string | null = null,
    ) => {
      // Signing is local work, not a call to storage, so a page of reports stays cheap.
      const media = await Promise.all(
        stored.flatMap(({ kind, key }) =>
          key ? [this.storage.createDownloadUrl(key).then((url) => ({ kind, url }))] : [],
        ),
      );
      const pasted = gif ? [{ kind: 'image' as const, url: gif }] : [];
      found.set(id, { ...content, media: [...media, ...pasted] });
    };
    const image = (key: string | null): Stored => ({ kind: 'image', key });

    for (const row of posts)
      await add(
        row.id,
        {
          text: row.body,
          author: row.author,
          anonymous: row.isAnonymous,
          removed: row.deletedAt !== null,
        },
        // With a video, the picture is its poster: a separate upload, so it is judged too.
        [...row.images.map((i) => image(i.key)), { kind: 'video', key: row.videoKey }],
      );
    for (const row of comments)
      await add(
        row.id,
        {
          text: row.body,
          author: row.author,
          anonymous: row.isAnonymous,
          removed: row.deletedAt !== null,
        },
        [image(row.imageKey)],
        row.gifUrl,
      );
    for (const row of plans)
      await add(
        row.id,
        {
          text: row.title,
          author: row.author,
          anonymous: false,
          removed: row.status === 'CANCELLED',
        },
        [image(row.coverKey)],
      );
    for (const row of events)
      if (row.host)
        await add(
          row.id,
          {
            text: row.title,
            author: row.host,
            anonymous: false,
            removed: row.status === 'CANCELLED',
          },
          [image(row.coverKey)],
        );
    for (const row of messages)
      if (row.sender)
        await add(
          row.id,
          {
            text: row.body ?? '',
            author: row.sender,
            anonymous: false,
            removed: row.deletedAt !== null,
          },
          [{ kind: MEDIA[row.kind] ?? 'image', key: row.mediaKey }, image(row.posterKey)],
          row.gifUrl,
        );
    for (const row of reviews)
      await add(
        row.id,
        {
          text: `${row.rating}/5 ${row.body ?? ''}`.trim(),
          author: row.reviewer,
          anonymous: false,
          removed: false,
        },
        [],
      );
    for (const row of circles)
      await add(
        row.id,
        {
          text: `${row.name}\n${row.description}`,
          author: row.createdBy,
          anonymous: false,
          removed: row.status !== 'APPROVED',
        },
        [image(row.coverKey)],
      );
    for (const row of listings)
      await add(
        row.id,
        {
          text: row.title,
          author: row.seller,
          anonymous: false,
          removed: row.status === 'REMOVED',
        },
        [image(row.photoKey)],
      );
    return found;
  }

  /**
   * Removes the reported thing and closes every open report about it, together with the audit
   * entry, in one transaction.
   */
  async takeDown(actor: Actor, reportId: string, resolution?: string) {
    const target = await this.prisma.$transaction(async (tx) => {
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
      return report;
    });
    // It goes from the screens of those who have the chat open, not only from the next visit.
    if (target.targetType === 'MESSAGE') this.messages.changed(target.targetId);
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
          const { postId, planId } = await tx.comment.findUniqueOrThrow({
            where: { id },
            select: { postId: true, planId: true },
          });
          await removeReplies(tx, id, postId ? { postId } : { planId: planId! });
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
      case 'REVIEW': {
        const review = await tx.eventReview.findUnique({
          where: { id },
          select: { hostId: true },
        });
        if (!review) return;
        await lockHost(tx, review.hostId);
        await tx.eventReview.deleteMany({ where: { id } });
        await refreshHostRating(tx, review.hostId);
        return;
      }
      case 'PLAN':
        await tx.plan.updateMany({
          where: { id, status: 'ACTIVE' },
          data: { status: 'CANCELLED' },
        });
        return;
      case 'COMMUNITY':
        await tx.community.updateMany({
          where: { id, status: 'APPROVED' },
          data: { status: 'ARCHIVED' },
        });
        return;
      case 'LISTING':
        await tx.thriftListing.updateMany({
          where: { id, status: { in: ['PENDING', 'APPROVED'] } },
          data: { status: 'REMOVED' },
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
