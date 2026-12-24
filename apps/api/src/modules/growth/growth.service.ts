import { Injectable } from '@nestjs/common';
import { type CursorQuery, cursorArgs, toPage } from '../../common/pagination/pagination.js';
import { PrismaService } from '../../infrastructure/prisma/prisma.service.js';
import { ImageUploadsService } from '../uploads/image-uploads.service.js';
import { SUPPORT_KEY } from './growth.schemas.js';

const MAX_SPONSORS = 50;

/** Offers from local places, and the page that asks for help with advertising. */
@Injectable()
export class GrowthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly uploads: ImageUploadsService,
  ) {}

  /** What runs now in my city or everywhere, newest first. */
  async promos(viewerId: string, query: CursorQuery) {
    const now = new Date();
    const rows = await this.prisma.promo.findMany({
      where: {
        isActive: true,
        startsAt: { lte: now },
        endsAt: { gt: now },
        OR: await this.near(viewerId),
      },
      select: { id: true, title: true, body: true, imageKey: true, link: true, endsAt: true },
      ...cursorArgs(query),
    });
    const { items, nextCursor } = toPage(rows, query.limit);
    return {
      items: await Promise.all(
        items.map(async ({ imageKey, endsAt, ...promo }) => ({
          ...promo,
          imageUrl: imageKey ? await this.uploads.url(imageKey) : null,
          endsAt: endsAt.toISOString(),
        })),
      ),
      nextCursor,
    };
  }

  async support(viewerId: string) {
    const near = await this.near(viewerId);
    const [setting, sponsors] = await Promise.all([
      this.prisma.appSetting.findUnique({ where: { key: SUPPORT_KEY } }),
      this.prisma.sponsor.findMany({
        where: { isActive: true, OR: near },
        orderBy: { id: 'asc' },
        take: MAX_SPONSORS,
        select: { id: true, name: true, logoKey: true, link: true },
      }),
    ]);
    return {
      instructions: typeof setting?.value === 'string' && setting.value ? setting.value : null,
      sponsors: await Promise.all(
        sponsors.map(async ({ logoKey, ...sponsor }) => ({
          ...sponsor,
          logoUrl: logoKey ? await this.uploads.url(logoKey) : null,
        })),
      ),
    };
  }

  private async near(viewerId: string) {
    const { cityId } = await this.prisma.user.findUniqueOrThrow({
      where: { id: viewerId },
      select: { cityId: true },
    });
    return [{ cityId: null }, ...(cityId ? [{ cityId }] : [])];
  }
}
