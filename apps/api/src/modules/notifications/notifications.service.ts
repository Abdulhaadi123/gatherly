import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import type { AuthUser } from '../../common/auth/auth.types.js';
import { type CursorQuery, cursorArgs, toPage } from '../../common/pagination/pagination.js';
import type { Prisma } from '../../generated/prisma/client.js';
import { PrismaService } from '../../infrastructure/prisma/prisma.service.js';
import { RealtimeBus } from '../../infrastructure/realtime/realtime.bus.js';
import { type PushInput, PushService } from '../push/push.service.js';
import { categoryOf, pushText } from '../push/push.templates.js';
import { NotificationPictures } from './notification-pictures.service.js';
import type { NotifyInput } from './notifications.schemas.js';

const ROWS_AT_ONCE = 1000;
/** More than this at once would all come and look in the same second. Their app looks by itself later. */
const TOLD_LIVE = 100;

@Injectable()
export class NotificationsService {
  private readonly logger = new Logger(NotificationsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly push: PushService,
    private readonly pictures: NotificationPictures,
    private readonly bus: RealtimeBus,
  ) {}

  /**
   * Creates an in-app notification and sends it to the person's phones (honouring their switches).
   * Other modules call this and never touch the table.
   */
  async notify(userId: string, input: NotifyInput): Promise<void> {
    await this.prisma.notification.create({
      data: {
        userId,
        type: input.type,
        title: input.title,
        body: input.body,
        data: (input.data ?? undefined) as Prisma.InputJsonValue | undefined,
      },
    });
    this.tell([userId], input);
  }

  /** Same, but a failure here must never fail the action that caused it (e.g. accepting a friend). */
  async notifySafely(userId: string, input: NotifyInput): Promise<void> {
    try {
      await this.notify(userId, input);
    } catch (error) {
      this.logger.error(`Could not notify ${userId} (${input.type}): ${String(error)}`);
    }
  }

  /** The same notification to many people, written together. Never fails the action that caused it. */
  async notifyManySafely(userIds: string[], input: NotifyInput): Promise<void> {
    if (userIds.length === 0) return;
    try {
      for (let at = 0; at < userIds.length; at += ROWS_AT_ONCE)
        await this.write(this.prisma, userIds.slice(at, at + ROWS_AT_ONCE), input);
      this.tell(userIds, input);
    } catch (error) {
      this.logger.error(
        `Could not notify ${userIds.length} people (${input.type}): ${String(error)}`,
      );
    }
  }

  /** Only the in-app rows, as part of the caller's transaction. `pushNow` tells the phones after it. */
  async write(tx: Prisma.TransactionClient, userIds: string[], input: NotifyInput): Promise<void> {
    await tx.notification.createMany({
      data: userIds.map((userId) => ({
        userId,
        type: input.type,
        title: input.title,
        body: input.body,
        data: (input.data ?? undefined) as Prisma.InputJsonValue | undefined,
      })),
    });
  }

  /** Waits until the push service has them, so that a campaign never piles up in memory. */
  pushNow(userIds: string[], input: NotifyInput): Promise<void> {
    return this.push.sendAndWait(this.pushOf(userIds, input));
  }

  /** As `notifySafely`, unless a notification with the same `key` reached this person within `withinMs`. */
  async notifyOnceSafely(
    userId: string,
    input: NotifyInput,
    once: { key: string; withinMs: number },
  ): Promise<void> {
    try {
      const recent = await this.prisma.notification.count({
        where: {
          userId,
          type: input.type,
          createdAt: { gt: new Date(Date.now() - once.withinMs) },
          data: { path: ['key'], equals: once.key },
        },
      });
      if (recent > 0) return;
      await this.notify(userId, { ...input, data: { ...input.data, key: once.key } });
    } catch (error) {
      this.logger.error(`Could not notify ${userId} (${input.type}): ${String(error)}`);
    }
  }

  /** Open apps, then phones. */
  private tell(userIds: string[], input: NotifyInput): void {
    if (userIds.length <= TOLD_LIVE) this.bus.publish({ userIds, event: { type: 'notice' } });
    this.push.send(this.pushOf(userIds, input));
  }

  private pushOf(userIds: string[], input: NotifyInput): PushInput {
    const data = input.data ?? {};
    const route = typeof data.route === 'string' ? data.route : '/notifications';
    return {
      userIds,
      category: categoryOf(input.type),
      content: (language) => ({
        title: input.title ?? 'Gatherly',
        body: input.body ?? pushText(input.type, data, language),
      }),
      data: { route },
    };
  }

  async list(userId: string, query: CursorQuery) {
    // Matches the (userId, createdAt DESC) index; the id breaks ties so paging is stable.
    const rows = await this.prisma.notification.findMany({
      where: { userId },
      ...cursorArgs(query, [{ createdAt: 'desc' }, { id: 'desc' }]),
    });
    const page = toPage(rows, query.limit, (n) => ({
      id: n.id,
      type: n.type,
      title: n.title,
      body: n.body,
      data: (n.data as Record<string, unknown> | null) ?? null,
      readAt: n.readAt?.toISOString() ?? null,
      createdAt: n.createdAt.toISOString(),
    }));
    const pictures = await this.pictures.of(page.items.map((n) => n.data));
    return {
      ...page,
      items: page.items.map((n, index) => ({ ...n, imageUrl: pictures[index] ?? null })),
    };
  }

  async unreadCount(userId: string): Promise<{ count: number }> {
    // Served by the partial index on unread rows, so it stays fast however long the history gets.
    return { count: await this.prisma.notification.count({ where: { userId, readAt: null } }) };
  }

  async markRead(
    userId: string,
    input: { ids?: string[]; all?: true },
  ): Promise<{ count: number }> {
    const result = await this.prisma.notification.updateMany({
      where: { userId, readAt: null, ...(input.ids ? { id: { in: input.ids } } : {}) },
      data: { readAt: new Date() },
    });
    return { count: result.count };
  }

  // ── Devices (push tokens) ───────────────────────────────────────────────────────

  /** A token belongs to one phone. If it was used by another account (shared phone), it moves here. */
  async registerDevice(
    { id: userId, sessionId }: AuthUser,
    input: { platform: 'ios' | 'android'; pushToken: string; appVersion?: string },
  ) {
    const device = await this.prisma.device.upsert({
      where: { pushToken: input.pushToken },
      update: {
        userId,
        platform: input.platform,
        appVersion: input.appVersion,
        lastSeenAt: new Date(),
      },
      create: {
        userId,
        platform: input.platform,
        pushToken: input.pushToken,
        appVersion: input.appVersion,
      },
    });
    // Signing this phone out later also stops what is sent to it.
    await this.prisma.session.updateMany({
      where: { id: sessionId, userId },
      data: { deviceId: device.id },
    });
    return { id: device.id, platform: device.platform, appVersion: device.appVersion };
  }

  async removeDevice(userId: string, deviceId: string): Promise<void> {
    const result = await this.prisma.device.deleteMany({ where: { id: deviceId, userId } });
    if (result.count === 0)
      throw new NotFoundException({ code: 'device_not_found', message: 'Device not found.' });
  }
}
