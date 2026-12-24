import { Injectable, NotFoundException } from '@nestjs/common';
import type { ConversationType } from '../../generated/prisma/client.js';
import { PrismaService } from '../../infrastructure/prisma/prisma.service.js';
import { BlocksService } from '../friends/blocks.service.js';
import { ConnectionsService } from '../friends/connections.service.js';
import type { ChatKind } from './chat.schemas.js';

export const KIND_OF: Record<ConversationType, ChatKind> = {
  DIRECT: 'direct',
  GROUP: 'group',
  EVENT: 'event',
  PLAN: 'plan',
  CIRCLE: 'circle',
};

/** How far a big event's chat reaches at once (pushes, member counts). */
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
  /** I deleted the chat for myself then; older messages are not mine to see any more. */
  clearedAt: Date | null;
}

/** What a chat belongs to; `refId` is missing only when the event, plan or circle is gone. */
type Source = { type: ConversationType; refId: string | null };

export const chatNotFound = () =>
  new NotFoundException({ code: 'chat_not_found', message: 'This chat is not available.' });

/**
 * The one place that decides who is in which chat. Direct and group chats have their own member
 * list; event, plan and Lounge chats follow the seat, the plan or the circle, so leaving those takes
 * the chat away at once.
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
        eventId: true,
        planId: true,
        communityId: true,
        introducedById: true,
        listingId: true,
        members: {
          where: { userId },
          select: { userId: true, isAdmin: true, leftAt: true, clearedAt: true },
        },
      },
    });
    if (!c) throw chatNotFound();
    const me = c.members[0];
    const base = {
      id: c.id,
      type: c.type,
      otherId: null,
      imageKey: null,
      clearedAt: me?.clearedAt ?? null,
    };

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
        closedReason: await this.directClosed(userId, person.id, {
          active: person.status === 'ACTIVE',
          open: c.introducedById !== null || c.listingId !== null,
        }),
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

    const source = await this.source(userId, c.type, c.eventId ?? c.planId ?? c.communityId);
    return { ...base, ...source };
  }

  /** The rights someone has in an event, plan or Lounge chat, from the thing itself. */
  async source(
    userId: string,
    type: ConversationType,
    refId: string | null,
  ): Promise<Pick<Room, 'refId' | 'title' | 'imageKey' | 'isAdmin' | 'closedReason'>> {
    if (!refId) throw chatNotFound();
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
    if (type === 'CIRCLE') {
      // Only a Lounge has a chat. Nobody runs it: the moderators look after it.
      const lounge = await this.prisma.community.findFirst({
        where: {
          id: refId,
          isLounge: true,
          status: 'APPROVED',
          members: { some: { userId, status: 'ACTIVE' } },
        },
        select: { name: true, coverKey: true },
      });
      if (!lounge) throw chatNotFound();
      return {
        refId,
        title: lounge.name,
        imageKey: lounge.coverKey,
        isAdmin: false,
        closedReason: null,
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

  /** Who runs an event or plan chat: the host and co-hosts, or the plan's author. Nobody in others. */
  async runners(room: Source): Promise<string[]> {
    if (!room.refId) return [];
    if (room.type === 'EVENT') {
      const event = await this.prisma.event.findUnique({
        where: { id: room.refId },
        select: {
          hostId: true,
          coHosts: { where: { status: 'JOINED' }, select: { userId: true } },
        },
      });
      if (!event) return [];
      const hosts = event.coHosts.map((h) => h.userId);
      return [...new Set(event.hostId ? [event.hostId, ...hosts] : hosts)];
    }
    if (room.type !== 'PLAN') return [];
    const plan = await this.prisma.plan.findUnique({
      where: { id: room.refId },
      select: { authorId: true },
    });
    return plan ? [plan.authorId] : [];
  }

  /** How many are in it, without loading them. */
  async headcount(room: Pick<Room, 'id' | 'type' | 'refId'>): Promise<number> {
    if (room.type === 'GROUP' || room.type === 'DIRECT')
      return this.prisma.conversationMember.count({
        where: { conversationId: room.id, leftAt: null },
      });
    if (room.type === 'CIRCLE') {
      const lounge = await this.prisma.community.findUnique({
        where: { id: room.refId! },
        select: { memberCount: true },
      });
      return lounge?.memberCount ?? 0;
    }
    const hosts = await this.runners(room);
    const guests =
      room.type === 'EVENT'
        ? await this.prisma.registration.count({
            where: {
              eventId: room.refId!,
              status: { in: ['CONFIRMED', 'ATTENDED'] },
              userId: { notIn: hosts },
            },
          })
        : await this.prisma.planParticipant.count({
            where: { planId: room.refId!, status: 'JOINED', userId: { notIn: hosts } },
          });
    return hosts.length + guests;
  }

  /** The first people of a conversation for its member list, those who run it on top. */
  async roster(
    room: Pick<Room, 'id' | 'type' | 'refId'>,
    limit: number,
  ): Promise<{ userId: string; isAdmin: boolean }[]> {
    if (room.type === 'GROUP' || room.type === 'DIRECT')
      return this.prisma.conversationMember.findMany({
        where: { conversationId: room.id, leftAt: null },
        orderBy: [{ isAdmin: 'desc' }, { joinedAt: 'asc' }, { userId: 'asc' }],
        take: limit,
        select: { userId: true, isAdmin: true },
      });
    if (room.type === 'CIRCLE') {
      const people = await this.prisma.communityMember.findMany({
        where: { communityId: room.refId!, status: 'ACTIVE' },
        orderBy: [{ joinedAt: 'asc' }, { userId: 'asc' }],
        take: limit,
        select: { userId: true },
      });
      return people.map(({ userId }) => ({ userId, isAdmin: false }));
    }
    const [hosts, guests] = await Promise.all([this.runners(room), this.guests(room, limit)]);
    return [...new Set([...hosts, ...guests])]
      .slice(0, limit)
      .map((userId, index) => ({ userId, isAdmin: index < hosts.length }));
  }

  /**
   * Everyone who gets what is said here, at most `MAX_AUDIENCE` guests. Not for a Lounge: that is a
   * whole city, and it is never told of a message one by one.
   */
  async audience(conversationId: string): Promise<string[]> {
    const c = await this.prisma.conversation.findUniqueOrThrow({
      where: { id: conversationId },
      select: { type: true, eventId: true, planId: true },
    });
    if (c.type === 'DIRECT' || c.type === 'GROUP') {
      const rows = await this.prisma.conversationMember.findMany({
        where: { conversationId, leftAt: null },
        select: { userId: true },
      });
      return rows.map((r) => r.userId);
    }
    const room = { type: c.type, refId: c.eventId ?? c.planId };
    const [hosts, guests] = await Promise.all([
      this.runners(room),
      this.guests(room, MAX_AUDIENCE),
    ]);
    return [...new Set([...hosts, ...guests])];
  }

  /** Those with a seat at the event, or who are in on the plan. */
  private async guests(room: Source, take: number): Promise<string[]> {
    if (!room.refId) return [];
    const rows =
      room.type === 'EVENT'
        ? await this.prisma.registration.findMany({
            where: { eventId: room.refId, status: { in: ['CONFIRMED', 'ATTENDED'] } },
            orderBy: { id: 'asc' },
            select: { userId: true },
            take,
          })
        : await this.prisma.planParticipant.findMany({
            where: { planId: room.refId, status: 'JOINED' },
            orderBy: { userId: 'asc' },
            select: { userId: true },
            take,
          });
    return rows.map((r) => r.userId);
  }

  private async directClosed(
    me: string,
    other: string,
    { active, open }: { active: boolean; open: boolean },
  ) {
    if (!active) return 'closed' as const;
    if (await this.blocks.isBlockedEitherWay(me, other)) return 'blocked' as const;
    // A Premium message without matching, or a question about something for sale, leaves the chat
    // open to both, to answer or to block.
    if (open) return null;
    const friends = await this.connections.friendsAmong(me, [other]);
    return friends.length === 0 ? ('not_connected' as const) : null;
  }
}
