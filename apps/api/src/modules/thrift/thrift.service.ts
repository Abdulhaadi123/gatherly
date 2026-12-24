import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { type CursorQuery, cursorArgs, toPage } from '../../common/pagination/pagination.js';
import { contains } from '../../common/prisma/search.js';
import type { Prisma } from '../../generated/prisma/client.js';
import { PrismaService } from '../../infrastructure/prisma/prisma.service.js';
import type { AllowedImageType } from '../../infrastructure/storage/object-storage.js';
import { ConversationsService } from '../chat/conversations.service.js';
import { UserSummaryService } from '../directory/user-summary.service.js';
import { BlocksService } from '../friends/blocks.service.js';
import { ReportsService } from '../friends/reports.service.js';
import { ImageUploadsService } from '../uploads/image-uploads.service.js';
import {
  type CreateListingInput,
  LISTING_FOLDER,
  type ListingCard,
  type ListingDetail,
  type ListingListQuery,
} from './thrift.schemas.js';

/** So that one person cannot fill the moderators' queue. */
const MAX_PENDING = 5;

const cardSelect = {
  id: true,
  title: true,
  priceMinor: true,
  currency: true,
  photoKey: true,
  status: true,
  reviewNote: true,
  createdAt: true,
} satisfies Prisma.ThriftListingSelect;
type CardRow = Prisma.ThriftListingGetPayload<{ select: typeof cardSelect }>;

const notFound = () =>
  new NotFoundException({
    code: 'listing_not_found',
    message: 'This item is not for sale any more.',
  });

/**
 * Thrift: things members sell in their own city. We show them and let the two people talk; paying
 * and handing over is between them.
 */
@Injectable()
export class ThriftService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly uploads: ImageUploadsService,
    private readonly summaries: UserSummaryService,
    private readonly blocks: BlocksService,
    private readonly reports: ReportsService,
    private readonly conversations: ConversationsService,
  ) {}

  /** What is for sale in my city, newest first. */
  async browse(viewerId: string, query: ListingListQuery) {
    const { cityId } = await this.prisma.user.findUniqueOrThrow({
      where: { id: viewerId },
      select: { cityId: true },
    });
    if (!cityId) return { items: [], nextCursor: null };
    const rows = await this.prisma.thriftListing.findMany({
      where: {
        cityId,
        status: 'APPROVED',
        title: query.q ? contains(query.q) : undefined,
        seller: { status: 'ACTIVE', ...this.blocks.visibleTo(viewerId) },
      },
      select: cardSelect,
      ...cursorArgs(query),
    });
    return this.page(rows, query.limit);
  }

  async mine(userId: string, query: CursorQuery) {
    const rows = await this.prisma.thriftListing.findMany({
      where: { sellerId: userId, status: { not: 'REMOVED' } },
      select: cardSelect,
      ...cursorArgs(query),
    });
    const { items, nextCursor } = toPage(rows, query.limit);
    return {
      items: await Promise.all(
        items.map(async (row) => ({ ...(await this.card(row)), reviewNote: row.reviewNote })),
      ),
      nextCursor,
    };
  }

  async detail(viewerId: string, listingId: string): Promise<ListingDetail> {
    const { sellerId, city, ...row } = await this.visible(viewerId, listingId);
    const seller = (await this.summaries.summaries([sellerId])).get(sellerId);
    if (!seller) throw notFound();
    const isMine = sellerId === viewerId;
    return {
      ...(await this.card(row)),
      reviewNote: isMine ? row.reviewNote : null,
      city: city.name,
      seller,
      isMine,
    };
  }

  photoTicket(userId: string, contentType: AllowedImageType, sizeBytes: number) {
    return this.uploads.createTicket(userId, LISTING_FOLDER, contentType, sizeBytes);
  }

  /** Waits for a moderator; nobody but the seller sees it until then. */
  async create(userId: string, input: CreateListingInput): Promise<ListingDetail> {
    const { cityId } = await this.prisma.user.findUniqueOrThrow({
      where: { id: userId },
      select: { cityId: true },
    });
    if (!cityId)
      throw new ConflictException({
        code: 'city_required',
        message: 'Choose your city on your profile first.',
      });
    const photoKey = await this.uploads.verify(userId, LISTING_FOLDER, input.photoKey);
    const { id } = await this.prisma.$transaction(async (tx) => {
      // The person's row is locked first, so several submissions sent at once are counted one by one.
      await tx.$queryRaw`SELECT 1 FROM "users" WHERE "id" = ${userId}::uuid FOR UPDATE`;
      const pending = await tx.thriftListing.count({
        where: { sellerId: userId, status: 'PENDING' },
      });
      if (pending >= MAX_PENDING)
        throw new ConflictException({
          code: 'too_many_listings',
          message: 'You already have items waiting for review. Please wait for them first.',
        });
      return tx.thriftListing.create({
        data: {
          sellerId: userId,
          cityId,
          title: input.title,
          priceMinor: input.priceMinor,
          photoKey,
        },
        select: { id: true },
      });
    });
    return this.detail(userId, id);
  }

  /** Off the list, because it was sold or because the seller changed their mind. */
  async close(userId: string, listingId: string, as: 'SOLD' | 'REMOVED'): Promise<void> {
    const closed = await this.prisma.thriftListing.updateMany({
      where: {
        id: listingId,
        sellerId: userId,
        // Only what was for sale can be sold; anything of mine can be taken away.
        status: as === 'SOLD' ? 'APPROVED' : { not: 'REMOVED' },
      },
      data: { status: as },
    });
    if (closed.count === 0) throw notFound();
  }

  /** The way to the seller: a chat the two of them can use without being connected. */
  async contact(userId: string, listingId: string): Promise<{ conversationId: string }> {
    const listing = await this.visible(userId, listingId);
    if (listing.sellerId === userId)
      throw new BadRequestException({
        code: 'own_listing',
        message: 'This is your own item.',
      });
    if (listing.status !== 'APPROVED') throw notFound();
    return this.conversations.openAboutListing(userId, listing.sellerId, listingId);
  }

  async report(userId: string, listingId: string, reason: string, details?: string): Promise<void> {
    const listing = await this.visible(userId, listingId);
    if (listing.sellerId === userId)
      throw new BadRequestException({
        code: 'cannot_report_self',
        message: 'You cannot report your own item.',
      });
    await this.reports.file(userId, 'LISTING', listingId, reason, details);
  }

  // ── Internals ───────────────────────────────────────────────────────────────────

  /** One listing as this person may see it: my own always, others' once approved (sold ones stay readable). */
  private async visible(viewerId: string, listingId: string) {
    const row = await this.prisma.thriftListing.findFirst({
      where: {
        id: listingId,
        OR: [
          { sellerId: viewerId, status: { not: 'REMOVED' } },
          {
            status: { in: ['APPROVED', 'SOLD'] },
            seller: { status: 'ACTIVE', ...this.blocks.visibleTo(viewerId) },
          },
        ],
      },
      select: { ...cardSelect, sellerId: true, city: { select: { name: true } } },
    });
    if (!row) throw notFound();
    return row;
  }

  private async page(rows: CardRow[], limit: number) {
    const { items, nextCursor } = toPage(rows, limit);
    return { items: await Promise.all(items.map((row) => this.card(row))), nextCursor };
  }

  private async card(row: CardRow): Promise<ListingCard> {
    return {
      id: row.id,
      title: row.title,
      priceMinor: row.priceMinor,
      currency: row.currency,
      photoUrl: await this.uploads.url(row.photoKey),
      status: row.status,
      createdAt: row.createdAt.toISOString(),
    };
  }
}
