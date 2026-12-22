import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { z } from 'zod';
import { decodeCursor, encodeCursor } from '../../common/pagination/keyset.js';
import { Prisma } from '../../generated/prisma/client.js';
import { PrismaService } from '../../infrastructure/prisma/prisma.service.js';
import { UserSummaryService } from '../directory/user-summary.service.js';
import { ConnectionsService } from '../friends/connections.service.js';
import { NotificationsService } from '../notifications/notifications.service.js';
import { ImageUploadsService } from '../uploads/image-uploads.service.js';
import { ChatAccessService, chatNotFound, KIND_OF } from './chat-access.service.js';
import {
  type ChatDetail,
  type ChatKind,
  type ChatListQuery,
  type ChatSummary,
  MAX_GROUP_MEMBERS,
} from './chat.schemas.js';
import { MessagesService } from './messages.service.js';
import { RealtimeBus } from './realtime.bus.js';

const cursorSchema = z.object({ t: z.iso.datetime(), i: z.uuid() });

/** "Active now" means seen in the last few minutes (for people who show it). */
const ACTIVE_WITHIN_MS = 3 * 60_000;
const MAX_CIRCLE_CHATS = 200;
const MAX_EVENT_CHATS = 100;
/** Events stay in the chat list for a while after they end. */
const EVENT_LINGER_MS = 30 * 86_400_000;
const UNREAD_CAP = 100;

const SOURCE_OF = { circle: 'COMMUNITY', event: 'EVENT', plan: 'PLAN' } as const;
const SOURCE_FIELD = { COMMUNITY: 'communityId', EVENT: 'eventId', PLAN: 'planId' } as const;

interface Entry {
  kind: ChatKind;
  conversationId: string | null;
  refId: string;
  title: string;
  imageKey: string | null;
  /** The other person, for a direct chat. */
  otherId?: string;
  /** Since when this person has been in a circle or event chat, if they never opened it. */
  since?: Date;
  sortAt: Date;
}

interface LastRow {
  conversationId: string;
  kind: string;
  body: string | null;
  senderId: string | null;
  createdAt: Date;
  deletedAt: Date | null;
}

const uuidList = (ids: string[]) => Prisma.join(ids.map((id) => Prisma.sql`${id}::uuid`));

/** The chat list, opening chats, and the people in groups. */
@Injectable()
export class ConversationsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: ChatAccessService,
    private readonly messages: MessagesService,
    private readonly summaries: UserSummaryService,
    private readonly connections: ConnectionsService,
    private readonly notifications: NotificationsService,
    private readonly uploads: ImageUploadsService,
    private readonly bus: RealtimeBus,
  ) {}

  // ── Lists ───────────────────────────────────────────────────────────────────────

  async list(userId: string, query: ChatListQuery) {
    if (query.tab === 'circles') return this.page(userId, await this.circleEntries(userId), null);
    if (query.tab === 'events') return this.page(userId, await this.eventEntries(userId), null);
    return this.peoplePage(userId, query);
  }

  /** How many chats have something new, for the badge on the Chat tab. */
  async unreadChats(userId: string): Promise<{ count: number }> {
    const rows = await this.prisma.$queryRaw<{ n: number }[]>`
      SELECT count(*)::int AS n FROM "conversation_members" cm
      JOIN "conversations" c ON c."id" = cm."conversationId"
      WHERE cm."userId" = ${userId}::uuid AND cm."leftAt" IS NULL
        AND (cm."mutedUntil" IS NULL OR cm."mutedUntil" < now())
        AND EXISTS (
          SELECT 1 FROM "messages" m
          WHERE m."conversationId" = cm."conversationId" AND m."deletedAt" IS NULL
            AND m."kind" <> 'SYSTEM' AND m."senderId" <> cm."userId"
            AND m."createdAt" > coalesce(cm."lastReadAt", cm."joinedAt")
        )`;
    return { count: rows[0]?.n ?? 0 };
  }

  // ── Opening ─────────────────────────────────────────────────────────────────────

  async open(
    userId: string,
    kind: 'direct' | 'circle' | 'event' | 'plan',
    refId: string,
  ): Promise<{ conversationId: string }> {
    if (kind === 'direct') return this.openDirect(userId, refId);
    const type = SOURCE_OF[kind];
    // Throws for someone who is not in that circle, event or plan.
    await this.access.source(userId, type, refId);
    const field = SOURCE_FIELD[type];
    const where = { type, [field]: refId };
    let found = await this.prisma.conversation.findFirst({ where, select: { id: true } });
    if (!found) {
      try {
        found = await this.prisma.conversation.create({
          data: { ...where, lastMessageAt: new Date() },
          select: { id: true },
        });
      } catch (error) {
        // A partial unique index allows one chat per circle, event or plan.
        if (!isDuplicate(error)) throw error;
        found = await this.prisma.conversation.findFirstOrThrow({ where, select: { id: true } });
      }
    }
    await this.join(found.id, userId);
    return { conversationId: found.id };
  }

  private async openDirect(userId: string, otherId: string) {
    if (userId === otherId) throw chatNotFound();
    const friends = await this.connections.friendsAmong(userId, [otherId]);
    const directKey = [userId, otherId].sort().join(':');
    const existing = await this.prisma.conversation.findUnique({
      where: { directKey },
      select: { id: true },
    });
    if (existing) return { conversationId: existing.id };
    if (friends.length === 0)
      throw new ForbiddenException({
        code: 'not_connected',
        message: 'You can message people you are connected with.',
      });
    try {
      const made = await this.prisma.conversation.create({
        data: {
          type: 'DIRECT',
          directKey,
          createdById: userId,
          lastMessageAt: new Date(),
          members: { create: [{ userId }, { userId: otherId }] },
        },
        select: { id: true },
      });
      return { conversationId: made.id };
    } catch (error) {
      if (!isDuplicate(error)) throw error;
      const made = await this.prisma.conversation.findUniqueOrThrow({
        where: { directKey },
        select: { id: true },
      });
      return { conversationId: made.id };
    }
  }

  async detail(userId: string, conversationId: string): Promise<ChatDetail> {
    const room = await this.access.room(userId, conversationId);
    if (room.type !== 'DIRECT') await this.join(conversationId, userId);
    const [mine, audience] = await Promise.all([
      this.prisma.conversationMember.findUnique({
        where: { conversationId_userId: { conversationId, userId } },
        select: { mutedUntil: true },
      }),
      this.access.audience(conversationId),
    ]);
    const [active, seen] = room.otherId
      ? await Promise.all([
          this.activeNow([room.otherId]),
          this.seenBy(conversationId, userId, room.otherId),
        ])
      : [new Set<string>(), null];
    return {
      conversationId,
      kind: KIND_OF[room.type],
      refId: room.refId,
      title: room.title,
      imageUrl: room.imageKey ? await this.uploads.url(room.imageKey) : null,
      memberCount: audience.length,
      isAdmin: room.isAdmin,
      canSend: room.closedReason === null,
      closedReason: room.closedReason,
      muted: (mine?.mutedUntil?.getTime() ?? 0) > Date.now(),
      activeNow: room.otherId ? active.has(room.otherId) : false,
      seenMessageId: seen,
    };
  }

  // ── Reading and muting ──────────────────────────────────────────────────────────

  async read(userId: string, conversationId: string, messageId: string): Promise<void> {
    const room = await this.access.room(userId, conversationId);
    const message = await this.prisma.message.findFirst({
      where: { id: messageId, conversationId },
      select: { createdAt: true },
    });
    if (!message) return;
    await this.join(conversationId, userId);
    // Never moves backwards, however late a request arrives.
    const moved = await this.prisma.conversationMember.updateMany({
      where: {
        conversationId,
        userId,
        OR: [{ lastReadAt: null }, { lastReadAt: { lt: message.createdAt } }],
      },
      data: { lastReadMessageId: messageId, lastReadAt: message.createdAt },
    });
    if (moved.count === 1 && room.type === 'DIRECT' && (await this.sharesReceipts(userId)))
      this.bus.publish({
        room: conversationId,
        event: { type: 'read', conversationId, userId, messageId },
      });
  }

  async mute(userId: string, conversationId: string, hours: number | null): Promise<void> {
    await this.access.room(userId, conversationId);
    const mutedUntil = hours === null ? null : new Date(Date.now() + hours * 3_600_000);
    await this.join(conversationId, userId);
    await this.prisma.conversationMember.update({
      where: { conversationId_userId: { conversationId, userId } },
      data: { mutedUntil },
    });
  }

  // ── Groups ──────────────────────────────────────────────────────────────────────

  async createGroup(userId: string, title: string, memberIds: string[]) {
    const others = await this.invitable(userId, memberIds);
    const group = await this.prisma.conversation.create({
      data: {
        type: 'GROUP',
        title,
        createdById: userId,
        maxMembers: MAX_GROUP_MEMBERS,
        lastMessageAt: new Date(),
        members: {
          create: [{ userId, isAdmin: true }, ...others.map((id) => ({ userId: id }))],
        },
      },
      select: { id: true },
    });
    await this.messages.system(group.id, userId, 'group_created');
    await this.welcome(userId, group.id, title, others);
    return { conversationId: group.id };
  }

  async rename(userId: string, conversationId: string, title: string): Promise<void> {
    await this.adminGroup(userId, conversationId);
    await this.prisma.conversation.update({ where: { id: conversationId }, data: { title } });
    await this.messages.system(conversationId, userId, 'renamed');
  }

  async addMembers(userId: string, conversationId: string, userIds: string[]): Promise<void> {
    const room = await this.adminGroup(userId, conversationId);
    const already = await this.prisma.conversationMember.findMany({
      where: { conversationId, leftAt: null },
      select: { userId: true },
    });
    const inside = new Set(already.map((m) => m.userId));
    const wanted = userIds.filter((id) => !inside.has(id));
    if (wanted.length === 0) return;
    const others = await this.invitable(userId, wanted);
    await this.prisma.$transaction(async (tx) => {
      // Additions to one group take turns, so it can never grow past its limit.
      await tx.$queryRaw`SELECT 1 FROM "conversations" WHERE "id" = ${conversationId}::uuid FOR UPDATE`;
      const count = await tx.conversationMember.count({
        where: { conversationId, leftAt: null },
      });
      if (count + others.length > MAX_GROUP_MEMBERS)
        throw new ConflictException({
          code: 'group_full',
          message: `A group can have up to ${MAX_GROUP_MEMBERS} people.`,
        });
      for (const id of others)
        await tx.conversationMember.upsert({
          where: { conversationId_userId: { conversationId, userId: id } },
          create: { conversationId, userId: id },
          update: { leftAt: null, isAdmin: false, joinedAt: new Date() },
        });
    });
    for (const id of others) await this.messages.system(conversationId, userId, 'member_added', id);
    await this.welcome(userId, conversationId, room.title, others);
  }

  /** An admin removes someone, or anyone leaves. A group is never left without an admin. */
  async removeMember(userId: string, conversationId: string, targetId: string): Promise<void> {
    const room = await this.access.room(userId, conversationId);
    if (room.type !== 'GROUP') throw chatNotFound();
    const leaving = userId === targetId;
    if (!leaving && !room.isAdmin) throw notAdmin();
    const moved = await this.prisma.conversationMember.updateMany({
      where: { conversationId, userId: targetId, leftAt: null },
      data: { leftAt: new Date(), isAdmin: false },
    });
    if (moved.count === 0)
      throw new NotFoundException({ code: 'user_not_found', message: 'User not found.' });
    const admins = await this.prisma.conversationMember.count({
      where: { conversationId, leftAt: null, isAdmin: true },
    });
    if (admins === 0) {
      const next = await this.prisma.conversationMember.findFirst({
        where: { conversationId, leftAt: null },
        orderBy: [{ joinedAt: 'asc' }, { userId: 'asc' }],
        select: { userId: true },
      });
      if (next)
        await this.prisma.conversationMember.update({
          where: { conversationId_userId: { conversationId, userId: next.userId } },
          data: { isAdmin: true },
        });
    }
    this.bus.publish({ kick: { room: conversationId, userId: targetId } });
    await this.messages.system(
      conversationId,
      userId,
      leaving ? 'member_left' : 'member_removed',
      leaving ? undefined : targetId,
    );
  }

  async members(userId: string, conversationId: string) {
    const room = await this.access.room(userId, conversationId);
    const admins = new Set<string>();
    if (room.type === 'GROUP' || room.type === 'DIRECT') {
      const rows = await this.prisma.conversationMember.findMany({
        where: { conversationId, leftAt: null, isAdmin: true },
        select: { userId: true },
      });
      rows.forEach((r) => admins.add(r.userId));
    }
    const ids = (await this.access.audience(conversationId)).slice(0, 200);
    const people = await this.summaries.summaries(ids);
    return {
      items: ids.flatMap((id) => {
        const user = people.get(id);
        return user ? [{ user, isAdmin: admins.has(id) }] : [];
      }),
    };
  }

  // ── Internals ───────────────────────────────────────────────────────────────────

  /** A read position for this person, if they do not have one yet. Never revives one who left. */
  private async join(conversationId: string, userId: string): Promise<void> {
    await this.prisma.conversationMember.createMany({
      data: [{ conversationId, userId, lastReadAt: new Date() }],
      skipDuplicates: true,
    });
  }

  /** Group members must be my connections, of my city and tier. */
  private async invitable(userId: string, ids: string[]): Promise<string[]> {
    const wanted = [...new Set(ids)].filter((id) => id !== userId);
    const friends = await this.connections.friendsAmong(userId, wanted);
    const me = await this.prisma.user.findUniqueOrThrow({
      where: { id: userId },
      select: { cityId: true, tier: true },
    });
    const ok = await this.prisma.user.findMany({
      where: { id: { in: friends }, status: 'ACTIVE', cityId: me.cityId, tier: me.tier },
      select: { id: true },
    });
    if (wanted.length === 0 || ok.length !== wanted.length)
      throw new BadRequestException({
        code: 'cannot_add_to_group',
        message: 'You can add people you are connected with in your city.',
      });
    return ok.map((u) => u.id);
  }

  private async adminGroup(userId: string, conversationId: string) {
    const room = await this.access.room(userId, conversationId);
    if (room.type !== 'GROUP') throw chatNotFound();
    if (!room.isAdmin) throw notAdmin();
    return room;
  }

  private async welcome(actorId: string, conversationId: string, title: string, userIds: string[]) {
    const { displayName } = await this.prisma.user.findUniqueOrThrow({
      where: { id: actorId },
      select: { displayName: true },
    });
    await this.notifications.notifyManySafely(userIds, {
      type: 'chat_group_added',
      data: { route: `/chats/${conversationId}`, person: displayName, name: title },
    });
    this.bus.publish({ userIds, event: { type: 'inbox', conversationId } });
  }

  private async peoplePage(userId: string, query: ChatListQuery) {
    const after = query.cursor ? decodeCursor(query.cursor, cursorSchema) : null;
    const rows = await this.prisma.conversation.findMany({
      where: {
        AND: [
          {
            type: { in: ['DIRECT', 'GROUP', 'PLAN'] },
            members: { some: { userId, leftAt: null } },
          },
          // A plan chat stays only while I am still in the plan.
          {
            OR: [
              { type: { not: 'PLAN' } },
              { plan: { authorId: userId } },
              { plan: { participants: { some: { userId, status: 'JOINED' } } } },
            ],
          },
          ...(after
            ? [
                {
                  OR: [
                    { lastMessageAt: { lt: new Date(after.t) } },
                    { lastMessageAt: new Date(after.t), id: { lt: after.i } },
                  ],
                },
              ]
            : []),
        ],
      },
      orderBy: [{ lastMessageAt: 'desc' }, { id: 'desc' }],
      take: query.limit + 1,
      select: {
        id: true,
        type: true,
        title: true,
        lastMessageAt: true,
        createdAt: true,
        plan: { select: { id: true, title: true, coverKey: true } },
        members: {
          where: { userId: { not: userId } },
          take: 1,
          select: {
            user: {
              select: {
                id: true,
                displayName: true,
                photos: { where: { isMain: true, status: 'APPROVED' }, select: { key: true } },
              },
            },
          },
        },
      },
    });
    const slice = rows.slice(0, query.limit);
    const entries = slice.map((c): Entry => {
      const other = c.members[0]?.user;
      const base = { conversationId: c.id, sortAt: c.lastMessageAt ?? c.createdAt };
      if (c.type === 'DIRECT')
        return {
          ...base,
          kind: 'direct',
          refId: other?.id ?? c.id,
          otherId: other?.id,
          title: other?.displayName ?? '',
          imageKey: other?.photos[0]?.key ?? null,
        };
      if (c.type === 'PLAN')
        return {
          ...base,
          kind: 'plan',
          refId: c.plan?.id ?? c.id,
          title: c.plan?.title ?? '',
          imageKey: c.plan?.coverKey ?? null,
        };
      return { ...base, kind: 'group', refId: c.id, title: c.title ?? '', imageKey: null };
    });
    const last = slice.at(-1);
    return this.page(
      userId,
      entries,
      rows.length > query.limit && last
        ? encodeCursor({ t: (last.lastMessageAt ?? last.createdAt).toISOString(), i: last.id })
        : null,
    );
  }

  private async circleEntries(userId: string): Promise<Entry[]> {
    const circles = await this.prisma.community.findMany({
      where: { status: 'APPROVED', members: { some: { userId, status: 'ACTIVE' } } },
      take: MAX_CIRCLE_CHATS,
      select: {
        id: true,
        name: true,
        coverKey: true,
        createdAt: true,
        conversations: { where: { type: 'COMMUNITY' }, select: { id: true, lastMessageAt: true } },
        members: { where: { userId }, select: { joinedAt: true } },
      },
    });
    return circles.map((c) => ({
      since: c.members[0]?.joinedAt ?? undefined,
      kind: 'circle' as const,
      conversationId: c.conversations[0]?.id ?? null,
      refId: c.id,
      title: c.name,
      imageKey: c.coverKey,
      sortAt: c.conversations[0]?.lastMessageAt ?? c.createdAt,
    }));
  }

  private async eventEntries(userId: string): Promise<Entry[]> {
    const events = await this.prisma.event.findMany({
      where: {
        status: 'PUBLISHED',
        endsAt: { gt: new Date(Date.now() - EVENT_LINGER_MS) },
        OR: [
          { hostId: userId },
          { coHosts: { some: { userId, status: 'JOINED' } } },
          { registrations: { some: { userId, status: { in: ['CONFIRMED', 'ATTENDED'] } } } },
        ],
      },
      orderBy: { startsAt: 'desc' },
      take: MAX_EVENT_CHATS,
      select: {
        id: true,
        title: true,
        coverKey: true,
        createdAt: true,
        conversations: { where: { type: 'EVENT' }, select: { id: true, lastMessageAt: true } },
        registrations: { where: { userId }, select: { confirmedAt: true, requestedAt: true } },
      },
    });
    return events.map((e) => ({
      since: e.registrations[0]?.confirmedAt ?? e.registrations[0]?.requestedAt ?? e.createdAt,
      kind: 'event' as const,
      conversationId: e.conversations[0]?.id ?? null,
      refId: e.id,
      title: e.title,
      imageKey: e.coverKey,
      sortAt: e.conversations[0]?.lastMessageAt ?? e.createdAt,
    }));
  }

  /** Adds last message, unread count, mute and presence with a fixed number of queries. */
  private async page(
    userId: string,
    entries: Entry[],
    nextCursor: string | null,
  ): Promise<{ items: ChatSummary[]; nextCursor: string | null }> {
    const ids = entries.flatMap((e) => (e.conversationId ? [e.conversationId] : []));
    // Circle and event chats never opened still count what arrived since the person joined.
    const unseen = entries.flatMap((e) =>
      e.conversationId && e.since
        ? [{ conversationId: e.conversationId, userId, joinedAt: e.since }]
        : [],
    );
    if (unseen.length > 0)
      await this.prisma.conversationMember.createMany({ data: unseen, skipDuplicates: true });
    const [last, unread, mine] = await Promise.all([
      this.lastMessages(userId, ids),
      this.unreadIn(userId, ids),
      this.prisma.conversationMember.findMany({
        where: { userId, conversationId: { in: ids } },
        select: { conversationId: true, mutedUntil: true },
      }),
    ]);
    const senders = await this.summaries.summaries([
      ...new Set([...last.values()].flatMap((m) => (m.senderId ? [m.senderId] : []))),
    ]);
    const active = await this.activeNow(entries.flatMap((e) => (e.otherId ? [e.otherId] : [])));
    const muted = new Map(mine.map((m) => [m.conversationId, m.mutedUntil?.getTime() ?? 0]));
    const now = Date.now();
    const sorted = [...entries].sort((a, b) => b.sortAt.getTime() - a.sortAt.getTime());
    const items = await Promise.all(
      sorted.map(async (e): Promise<ChatSummary> => {
        const message = e.conversationId ? last.get(e.conversationId) : undefined;
        return {
          kind: e.kind,
          conversationId: e.conversationId,
          refId: e.refId,
          title: e.title,
          imageUrl: e.imageKey ? await this.uploads.url(e.imageKey) : null,
          lastMessage: message
            ? {
                kind: message.kind,
                text: message.deletedAt || message.kind === 'SYSTEM' ? '' : (message.body ?? ''),
                senderName: message.senderId
                  ? (senders.get(message.senderId)?.displayName ?? null)
                  : null,
                isMine: message.senderId === userId,
                at: message.createdAt.toISOString(),
              }
            : null,
          unread: e.conversationId ? (unread.get(e.conversationId) ?? 0) : 0,
          muted: e.conversationId ? (muted.get(e.conversationId) ?? 0) > now : false,
          activeNow: e.otherId ? active.has(e.otherId) : false,
        };
      }),
    );
    return { items, nextCursor };
  }

  /** The newest visible message of each chat: one index lookup per chat, in one query. */
  private async lastMessages(userId: string, ids: string[]): Promise<Map<string, LastRow>> {
    if (ids.length === 0) return new Map();
    const rows = await this.prisma.$queryRaw<LastRow[]>`
      SELECT m."conversationId", m."kind"::text AS "kind", m."body", m."senderId",
             m."createdAt", m."deletedAt"
      FROM "conversations" c
      CROSS JOIN LATERAL (
        SELECT * FROM "messages" msg
        WHERE msg."conversationId" = c."id"
          AND (msg."senderId" IS NULL OR NOT EXISTS (
            SELECT 1 FROM "blocks" b
            WHERE (b."blockerId" = ${userId}::uuid AND b."blockedId" = msg."senderId")
               OR (b."blockedId" = ${userId}::uuid AND b."blockerId" = msg."senderId")
          ))
        ORDER BY msg."id" DESC
        LIMIT 1
      ) m
      WHERE c."id" IN (${uuidList(ids)})`;
    return new Map(rows.map((r) => [r.conversationId, r]));
  }

  /** Unread messages per chat, counting no further than the badge shows. */
  private async unreadIn(userId: string, ids: string[]): Promise<Map<string, number>> {
    if (ids.length === 0) return new Map();
    const rows = await this.prisma.$queryRaw<{ conversationId: string; n: number }[]>`
      SELECT cm."conversationId", (
        SELECT count(*)::int FROM (
          SELECT 1 FROM "messages" m
          WHERE m."conversationId" = cm."conversationId" AND m."deletedAt" IS NULL
            AND m."kind" <> 'SYSTEM' AND m."senderId" <> cm."userId"
            AND m."createdAt" > coalesce(cm."lastReadAt", cm."joinedAt")
          LIMIT ${UNREAD_CAP}
        ) capped
      ) AS n
      FROM "conversation_members" cm
      WHERE cm."userId" = ${userId}::uuid AND cm."conversationId" IN (${uuidList(ids)})`;
    return new Map(rows.map((r) => [r.conversationId, r.n]));
  }

  /** Who among `ids` was here just now and does not hide it. */
  private async activeNow(ids: string[]): Promise<Set<string>> {
    if (ids.length === 0) return new Set();
    const rows = await this.prisma.user.findMany({
      where: {
        id: { in: ids },
        lastActiveAt: { gt: new Date(Date.now() - ACTIVE_WITHIN_MS) },
        NOT: { settings: { showActiveStatus: false } },
      },
      select: { id: true },
    });
    return new Set(rows.map((r) => r.id));
  }

  private async sharesReceipts(userId: string): Promise<boolean> {
    const hidden = await this.prisma.userSettings.count({
      where: { userId, readReceipts: false },
    });
    return hidden === 0;
  }

  /** Read receipts work both ways: off on either side hides them. */
  private async seenBy(conversationId: string, me: string, other: string): Promise<string | null> {
    const [mine, theirs] = await Promise.all([this.sharesReceipts(me), this.sharesReceipts(other)]);
    if (!mine || !theirs) return null;
    const row = await this.prisma.conversationMember.findUnique({
      where: { conversationId_userId: { conversationId, userId: other } },
      select: { lastReadMessageId: true },
    });
    return row?.lastReadMessageId ?? null;
  }
}

const notAdmin = () =>
  new ForbiddenException({ code: 'not_chat_admin', message: 'Only a group admin can do that.' });

const isDuplicate = (error: unknown) =>
  error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002';
