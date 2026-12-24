import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { type CursorQuery, cursorArgs, toPage } from '../../common/pagination/pagination.js';
import type { Prisma } from '../../generated/prisma/client.js';
import { PrismaService } from '../../infrastructure/prisma/prisma.service.js';
import type { AllowedImageType } from '../../infrastructure/storage/object-storage.js';
import { PROMO_FOLDER, SPONSOR_FOLDER, SUPPORT_KEY } from '../growth/growth.schemas.js';
import { ImageUploadsService } from '../uploads/image-uploads.service.js';
import type { Actor } from './admin.decorators.js';
import type {
  CreateCampaignInput,
  CreatePromoInput,
  CreateSponsorInput,
} from './admin-growth.schemas.js';
import { AuditService } from './audit.service.js';

const MAX_SPONSORS = 200;
const cityName = { city: { select: { name: true } } } as const;
const FOLDERS = { promo: PROMO_FOLDER, sponsor: SPONSOR_FOLDER } as const;

/** Promos, notifications to everybody, and the page that asks for help with advertising. */
@Injectable()
export class AdminGrowthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly uploads: ImageUploadsService,
  ) {}

  pictureTicket(
    adminId: string,
    kind: keyof typeof FOLDERS,
    contentType: AllowedImageType,
    sizeBytes: number,
  ) {
    return this.uploads.createTicket(adminId, FOLDERS[kind], contentType, sizeBytes);
  }

  // ── Promos ──────────────────────────────────────────────────────────────────────

  async promos(query: CursorQuery) {
    const rows = await this.prisma.promo.findMany({
      select: {
        id: true,
        title: true,
        body: true,
        imageKey: true,
        link: true,
        startsAt: true,
        endsAt: true,
        isActive: true,
        ...cityName,
      },
      ...cursorArgs(query),
    });
    const { items, nextCursor } = toPage(rows, query.limit);
    return {
      items: await Promise.all(
        items.map(async ({ imageKey, city, startsAt, endsAt, ...promo }) => ({
          ...promo,
          city: city?.name ?? null,
          imageUrl: await this.url(imageKey),
          startsAt: startsAt.toISOString(),
          endsAt: endsAt.toISOString(),
        })),
      ),
      nextCursor,
    };
  }

  async createPromo(actor: Actor, input: CreatePromoInput) {
    await this.assertCity(input.cityId);
    const imageKey = input.imageKey
      ? await this.uploads.verify(actor.adminId, PROMO_FOLDER, input.imageKey)
      : null;
    return this.audited(actor, 'promo.create', 'promo', { title: input.title }, (tx) =>
      tx.promo.create({ data: { ...input, imageKey }, select: { id: true } }),
    );
  }

  async switchPromo(actor: Actor, id: string, isActive: boolean) {
    return this.audited(actor, isActive ? 'promo.show' : 'promo.hide', 'promo', {}, async (tx) => {
      const { count } = await tx.promo.updateMany({ where: { id }, data: { isActive } });
      if (count === 0) throw notFound();
      return { id };
    });
  }

  // ── Campaigns ───────────────────────────────────────────────────────────────────

  async campaigns(query: CursorQuery) {
    const rows = await this.prisma.campaign.findMany({
      select: {
        id: true,
        type: true,
        name: true,
        title: true,
        body: true,
        route: true,
        scheduledFor: true,
        sentAt: true,
        cancelledAt: true,
        cursor: true,
        sentCount: true,
        ...cityName,
      },
      ...cursorArgs(query),
    });
    return toPage(
      rows,
      query.limit,
      ({ city, scheduledFor, sentAt, cancelledAt, cursor, ...c }) => ({
        ...c,
        city: city?.name ?? null,
        scheduledFor: scheduledFor.toISOString(),
        status: cancelledAt
          ? ('CANCELLED' as const)
          : sentAt
            ? ('SENT' as const)
            : cursor
              ? ('SENDING' as const)
              : ('SCHEDULED' as const),
      }),
    );
  }

  async createCampaign(actor: Actor, { scheduledFor, ...input }: CreateCampaignInput) {
    await this.assertCity(input.cityId);
    const at = new Date(Math.max(Date.now(), scheduledFor ? Date.parse(scheduledFor) : 0));
    return this.audited(
      actor,
      'campaign.create',
      'campaign',
      // What was said to everybody, and by whom, stays on record.
      { title: input.title, body: input.body, cityId: input.cityId, at: at.toISOString() },
      (tx) =>
        tx.campaign.create({
          data: { ...input, scheduledFor: at, createdById: actor.adminId },
          select: { id: true },
        }),
    );
  }

  /** Stops one that has not gone out, or the rest of one that is going out. */
  async cancelCampaign(actor: Actor, id: string) {
    return this.audited(actor, 'campaign.cancel', 'campaign', {}, async (tx) => {
      const { count } = await tx.campaign.updateMany({
        where: { id, sentAt: null, cancelledAt: null },
        data: { cancelledAt: new Date() },
      });
      if (count === 0)
        throw new ConflictException({
          code: 'already_sent',
          message: 'It has already gone out or was cancelled.',
        });
      return { id };
    });
  }

  // ── "Help Gatherly grow" ────────────────────────────────────────────────────────

  async support() {
    const [setting, sponsors] = await Promise.all([
      this.prisma.appSetting.findUnique({ where: { key: SUPPORT_KEY } }),
      this.prisma.sponsor.findMany({
        orderBy: { id: 'desc' },
        take: MAX_SPONSORS,
        select: { id: true, name: true, logoKey: true, link: true, isActive: true, ...cityName },
      }),
    ]);
    return {
      instructions: typeof setting?.value === 'string' ? setting.value : '',
      sponsors: await Promise.all(
        sponsors.map(async ({ logoKey, city, ...sponsor }) => ({
          ...sponsor,
          city: city?.name ?? null,
          logoUrl: await this.url(logoKey),
        })),
      ),
    };
  }

  async setSupportInstructions(actor: Actor, instructions: string) {
    // Where money is sent is a sensitive switch, so the new text is kept.
    await this.audited(actor, 'settings.support', 'setting', { instructions }, async (tx) => {
      await tx.appSetting.upsert({
        where: { key: SUPPORT_KEY },
        create: { key: SUPPORT_KEY, value: instructions },
        update: { value: instructions },
      });
      return {};
    });
    return { ok: true as const };
  }

  async createSponsor(actor: Actor, input: CreateSponsorInput) {
    await this.assertCity(input.cityId);
    const logoKey = input.logoKey
      ? await this.uploads.verify(actor.adminId, SPONSOR_FOLDER, input.logoKey)
      : null;
    return this.audited(actor, 'sponsor.create', 'sponsor', { name: input.name }, (tx) =>
      tx.sponsor.create({ data: { ...input, logoKey }, select: { id: true } }),
    );
  }

  async switchSponsor(actor: Actor, id: string, isActive: boolean) {
    const action = isActive ? 'sponsor.show' : 'sponsor.hide';
    return this.audited(actor, action, 'sponsor', {}, async (tx) => {
      const { count } = await tx.sponsor.updateMany({ where: { id }, data: { isActive } });
      if (count === 0) throw notFound();
      return { id };
    });
  }

  // ── Internals ───────────────────────────────────────────────────────────────────

  /** The change and its line in the audit log, both or neither. */
  private audited<T extends { id?: string }>(
    actor: Actor,
    action: string,
    entityType: string,
    metadata: Record<string, unknown>,
    change: (tx: Prisma.TransactionClient) => Promise<T>,
  ): Promise<T> {
    return this.prisma.$transaction(async (tx) => {
      const result = await change(tx);
      await this.audit.entry(
        {
          adminId: actor.adminId,
          action,
          entityType,
          entityId: result.id,
          metadata,
          ip: actor.ip,
        },
        tx,
      );
      return result;
    });
  }

  private async assertCity(cityId: string | null): Promise<void> {
    if (cityId && (await this.prisma.city.count({ where: { id: cityId } })) === 0)
      throw new NotFoundException({ code: 'city_not_found', message: 'We do not know this city.' });
  }

  private async url(key: string | null): Promise<string | null> {
    return key ? this.uploads.url(key) : null;
  }
}

const notFound = () => new NotFoundException({ code: 'not_found', message: 'It is not here.' });
