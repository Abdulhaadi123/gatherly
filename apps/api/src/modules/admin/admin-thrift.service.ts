import { ConflictException, Injectable } from '@nestjs/common';
import { cursorArgs, toPage } from '../../common/pagination/pagination.js';
import { PrismaService } from '../../infrastructure/prisma/prisma.service.js';
import { NotificationsService } from '../notifications/notifications.service.js';
import { ImageUploadsService } from '../uploads/image-uploads.service.js';
import type { Actor } from './admin.decorators.js';
import type { AdminListingListQuery, ListingDecision } from './admin-thrift.schemas.js';
import { AuditService } from './audit.service.js';

const MOVES = {
  approve: { from: 'PENDING', to: 'APPROVED', tell: 'listing_approved' },
  reject: { from: 'PENDING', to: 'REJECTED', tell: 'listing_rejected' },
  remove: { from: 'APPROVED', to: 'REMOVED', tell: 'listing_rejected' },
} as const;

/** The queue of things people want to sell. */
@Injectable()
export class AdminThriftService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly notifications: NotificationsService,
    private readonly uploads: ImageUploadsService,
  ) {}

  async list(query: AdminListingListQuery) {
    const rows = await this.prisma.thriftListing.findMany({
      where: { status: query.status },
      select: {
        id: true,
        title: true,
        priceMinor: true,
        currency: true,
        photoKey: true,
        status: true,
        reviewNote: true,
        createdAt: true,
        city: { select: { name: true } },
        seller: { select: { id: true, displayName: true } },
      },
      // First come, first reviewed; the rest newest first.
      ...cursorArgs(query, [{ id: query.status === 'PENDING' ? 'asc' : 'desc' }]),
    });
    const { items, nextCursor } = toPage(rows, query.limit);
    return {
      items: await Promise.all(
        items.map(async ({ photoKey, city, createdAt, ...listing }) => ({
          ...listing,
          city: city.name,
          photoUrl: await this.uploads.url(photoKey),
          createdAt: createdAt.toISOString(),
        })),
      ),
      nextCursor,
    };
  }

  async decide(actor: Actor, id: string, { decision, reason }: ListingDecision) {
    const { from, to, tell } = MOVES[decision];
    const listing = await this.prisma.$transaction(async (tx) => {
      // Only one admin decides, even if two click at once.
      const [moved] = await tx.thriftListing.updateManyAndReturn({
        where: { id, status: from },
        data: {
          status: to,
          reviewNote: reason ?? null,
          reviewedById: actor.adminId,
          reviewedAt: new Date(),
        },
        select: { sellerId: true, title: true },
      });
      if (!moved)
        throw new ConflictException({
          code: 'already_decided',
          message: 'This listing was already decided.',
        });
      await this.audit.entry(
        {
          adminId: actor.adminId,
          action: `listing.${decision}`,
          entityType: 'listing',
          entityId: id,
          metadata: { title: moved.title, reason },
          ip: actor.ip,
        },
        tx,
      );
      return moved;
    });
    await this.notifications.notifySafely(listing.sellerId, {
      type: tell,
      // The wording comes from the app; only an admin's own reason travels as text.
      body: decision === 'approve' ? undefined : reason,
      data: {
        route: decision === 'approve' ? `/thrift/${id}` : '/thrift/mine',
        name: listing.title,
      },
    });
    return { id, status: to };
  }
}
