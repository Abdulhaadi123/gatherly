import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { type CursorQuery, cursorArgs, toPage } from '../../common/pagination/pagination.js';
import type { Prisma } from '../../generated/prisma/client.js';
import { PrismaService } from '../../infrastructure/prisma/prisma.service.js';
import { PushService } from '../push/push.service.js';
import { categoryOf, pushText } from '../push/push.templates.js';
import type { NotifyInput } from './notifications.schemas.js';

@Injectable()
export class NotificationsService {
  private readonly logger = new Logger(NotificationsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly push: PushService,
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
    this.sendPush([userId], input);
  }

  /** Same, but a failure here must never fail the action that caused it (e.g. accepting a friend). */
  async notifySafely(userId: string, input: NotifyInput): Promise<void> {
    try {
      await this.notify(userId, input);
    } catch (error) {
      this.logger.error(`Could not notify ${userId} (${input.type}): ${String(error)}`);
    }
  }

  /** One insert for the same notification to many people. Never fails the action that caused it. */
  async notifyManySafely(userIds: string[], input: NotifyInput): Promise<void> {
    if (userIds.length === 0) return;
    try {
      await this.prisma.notification.createMany({
        data: userIds.map((userId) => ({
          userId,
          type: input.type,
          title: input.title,
          body: input.body,
          data: (input.data ?? undefined) as Prisma.InputJsonValue | undefined,
        })),
      });
      this.sendPush(userIds, input);
    } catch (error) {
      this.logger.error(
        `Could not notify ${userIds.length} people (${input.type}): ${String(error)}`,
      );
    }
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

  private sendPush(userIds: string[], input: NotifyInput): void {
    const data = input.data ?? {};
    const route = typeof data.route === 'string' ? data.route : '/notifications';
    this.push.send({
      userIds,
      category: categoryOf(input.type),
      content: (language) => ({
        title: input.title ?? 'Gatherly',
        body: input.body ?? pushText(input.type, data, language),
      }),
      data: { route },
    });
  }

  async list(userId: string, query: CursorQuery) {
    // Matches the (userId, createdAt DESC) index; the id breaks ties so paging is stable.
    const rows = await this.prisma.notification.findMany({
      where: { userId },
      ...cursorArgs(query, [{ createdAt: 'desc' }, { id: 'desc' }]),
    });
    return toPage(rows, query.limit, (n) => ({
      id: n.id,
      type: n.type,
      title: n.title,
      body: n.body,
      data: (n.data as Record<string, unknown> | null) ?? null,
      readAt: n.readAt?.toISOString() ?? null,
      createdAt: n.createdAt.toISOString(),
    }));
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
    userId: string,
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
    return { id: device.id, platform: device.platform, appVersion: device.appVersion };
  }

  async removeDevice(userId: string, deviceId: string): Promise<void> {
    const result = await this.prisma.device.deleteMany({ where: { id: deviceId, userId } });
    if (result.count === 0)
      throw new NotFoundException({ code: 'device_not_found', message: 'Device not found.' });
  }
}
