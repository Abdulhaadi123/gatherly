import { Injectable, NotFoundException } from '@nestjs/common';
import type { ConversationType } from '../../generated/prisma/client.js';
import { PrismaService } from '../../infrastructure/prisma/prisma.service.js';
import { BlocksService } from '../friends/blocks.service.js';
import { ConnectionsService } from '../friends/connections.service.js';
import type { ChatKind } from './chat.schemas.js';

export const KIND_OF: Record<ConversationType, ChatKind> = {
  DIRECT: 'direct',
  GROUP: 'group',
  COMMUNITY: 'circle',
  EVENT: 'event',
  PLAN: 'plan',
};

/** How far a big circle chat reaches at once (pushes, member counts). */
export const MAX_AUDIENCE = 5000;

/** What one person may do in one conversation, and how it looks to them. */
export interface Room {
  id: string;
  type: ConversationType;
  refId: string;
  title: string;
  /** Storage key of its picture, to be signed when shown. */
  imageKey: string | null;
  isAdmin: boolean;
  closedReason: 'blocked' | 'not_connected' | 'closed' | null;
  /** The other person of a direct chat. */
  otherId: string | null;
}

export const chatNotFound = () =>
  new NotFoundException({ code: 'chat_not_found', message: 'This chat is not available.' });

/**
 * The one place that decides who is in which chat. Direct and group chats have their own member
 * list; circle, event and plan chats follow the circle, the seat or the plan, so leaving those
 * takes the chat away at once.
 */
@Injectable()
export class ChatAccessService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly blocks: BlocksService,
    private readonly connections: ConnectionsService,
  ) {}

  async room(userId: string, conversationId: string): Promise<Room> {
    const c = await this.prisma.conversation.findUnique({
      where: { id: conversationId },
      select: {
        id: true,
        type: true,
        title: true,
        communityId: true,
        eventId: true,
        planId: true,
        members: {
          where: { userId },
          select: { userId: true, isAdmin: true, leftAt: true },
        },
      },
    });
    if (!c) throw chatNotFound();
    const me = c.members[0];
    const base = { id: c.id, type: c.type, otherId: null, imageKey: null };

    if (c.type === 'DIRECT') {
      if (!me) throw chatNotFound();
      const other = await this.prisma.conversationMember.findFirst({
        where: { conversationId, userId: { not: userId } },
        select: {
          user: {
            select: {
              id: true,
              displayName: true,
              status: true,
              photos: { where: { isMain: true, status: 'APPROVED' }, select: { key: true } },
            },
          },
        },
      });
      if (!other) throw chatNotFound();
      const person = other.user;
      return {
        ...base,
        refId: person.id,
        otherId: person.id,
        title: person.displayName,
        imageKey: person.photos[0]?.key ?? null,
        isAdmin: false,
        closedReason: await this.directClosed(userId, person.id, person.status === 'ACTIVE'),
      };
    }

    if (c.type === 'GROUP') {
      if (!me || me.leftAt) throw chatNotFound();
      return {
        ...base,
        refId: c.id,
        title: c.title ?? '',
        isAdmin: me.isAdmin,
        closedReason: null,
      };
    }

    const source = await this.source(userId, c.type, c.communityId ?? c.eventId ?? c.planId);
    return { ...base, ...source };
  }

  /** The rights someone has in a circle, event or plan chat, from the thing itself. */
  async source(
    userId: string,
    type: ConversationType,
    refId: string | null,
  ): Promise<Pick<Room, 'refId' | 'title' | 'imageKey' | 'isAdmin' | 'closedReason'>> {
    if (!refId) throw chatNotFound();
    if (type === 'COMMUNITY') {
      const circle = await this.prisma.community.findFirst({
        where: {
          id: refId,
          status: 'APPROVED',
          members: { some: { userId, status: 'ACTIVE' } },
        },
        select: {
          name: true,
          coverKey: true,
          members: { where: { userId }, select: { role: true } },
        },
      });
      if (!circle) throw chatNotFound();
      return {
        refId,
        title: circle.name,
        imageKey: circle.coverKey,
        isAdmin: circle.members[0]?.role !== 'MEMBER',
        closedReason: null,
      };
    }
    if (type === 'EVENT') {
      const event = await this.prisma.event.findFirst({
        where: {
          id: refId,
          OR: [
            { hostId: userId },
            { coHosts: { some: { userId, status: 'JOINED' } } },
            { registrations: { some: { userId, status: { in: ['CONFIRMED', 'ATTENDED'] } } } },
          ],
        },
        select: {
          title: true,
          coverKey: true,
          status: true,
          hostId: true,
          coHosts: { where: { userId, status: 'JOINED' }, select: { userId: true } },
        },
      });
      if (!event) throw chatNotFound();
      return {
        refId,
        title: event.title,
        imageKey: event.coverKey,
        isAdmin: event.hostId === userId || event.coHosts.length > 0,
        closedReason: event.status === 'CANCELLED' ? 'closed' : null,
      };
    }
    const plan = await this.prisma.plan.findFirst({
      where: {
        id: refId,
        OR: [{ authorId: userId }, { participants: { some: { userId, status: 'JOINED' } } }],
      },
      select: { title: true, coverKey: true, status: true, authorId: true },
    });
    if (!plan) throw chatNotFound();
    return {
      refId,
      title: plan.title,
      imageKey: plan.coverKey,
      isAdmin: plan.authorId === userId,
      closedReason: plan.status === 'CANCELLED' ? 'closed' : null,
    };
  }

  /** Everyone who is in a conversation right now. */
  async audience(conversationId: string): Promise<string[]> {
    const c = await this.prisma.conversation.findUniqueOrThrow({
      where: { id: conversationId },
      select: { type: true, communityId: true, eventId: true, planId: true },
    });
    if (c.type === 'DIRECT' || c.type === 'GROUP') {
      const rows = await this.prisma.conversationMember.findMany({
        where: { conversationId, leftAt: null },
        select: { userId: true },
      });
      return rows.map((r) => r.userId);
    }
    if (c.type === 'COMMUNITY') {
      const rows = await this.prisma.communityMember.findMany({
        where: { communityId: c.communityId!, status: 'ACTIVE' },
        select: { userId: true },
        take: MAX_AUDIENCE,
      });
      return rows.map((r) => r.userId);
    }
    if (c.type === 'EVENT') {
      const event = await this.prisma.event.findUniqueOrThrow({
        where: { id: c.eventId! },
        select: {
          hostId: true,
          coHosts: { where: { status: 'JOINED' }, select: { userId: true } },
          registrations: {
            where: { status: { in: ['CONFIRMED', 'ATTENDED'] } },
            select: { userId: true },
            take: MAX_AUDIENCE,
          },
        },
      });
      return [
        ...new Set([
          ...(event.hostId ? [event.hostId] : []),
          ...event.coHosts.map((h) => h.userId),
          ...event.registrations.map((r) => r.userId),
        ]),
      ];
    }
    const plan = await this.prisma.plan.findUniqueOrThrow({
      where: { id: c.planId! },
      select: {
        authorId: true,
        participants: { where: { status: 'JOINED' }, select: { userId: true } },
      },
    });
    return [...new Set([plan.authorId, ...plan.participants.map((p) => p.userId)])];
  }

  private async directClosed(me: string, other: string, otherActive: boolean) {
    if (!otherActive) return 'closed' as const;
    if (await this.blocks.isBlockedEitherWay(me, other)) return 'blocked' as const;
    const friends = await this.connections.friendsAmong(me, [other]);
    return friends.length === 0 ? ('not_connected' as const) : null;
  }
}
