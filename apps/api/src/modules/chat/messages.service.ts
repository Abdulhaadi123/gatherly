import { randomUUID } from 'node:crypto';
import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Env } from '../../config/env.schema.js';
import type { Prisma } from '../../generated/prisma/client.js';
import { PrismaService } from '../../infrastructure/prisma/prisma.service.js';
import { ObjectStorage } from '../../infrastructure/storage/object-storage.js';
import { type UserSummary, UserSummaryService } from '../directory/user-summary.service.js';
import { BlocksService } from '../friends/blocks.service.js';
import { ReportsService } from '../friends/reports.service.js';
import { castVote } from '../posts/poll-vote.js';
import { toPoll } from '../posts/posts.mapper.js';
import { PushService } from '../push/push.service.js';
import { ImageUploadsService } from '../uploads/image-uploads.service.js';
import { ChatAccessService, type Room } from './chat-access.service.js';
import {
  CHAT_IMAGE_FOLDER,
  CHAT_VOICE_FOLDER,
  type MessageResponse,
  type MessagesQuery,
  type SendMessageInput,
  VOICE_TYPES,
} from './chat.schemas.js';
import { RealtimeBus } from './realtime.bus.js';

const messageSelect = {
  id: true,
  conversationId: true,
  senderId: true,
  kind: true,
  body: true,
  mediaKey: true,
  mediaDurationMs: true,
  metadata: true,
  createdAt: true,
  deletedAt: true,
  replyTo: { select: { id: true, body: true, senderId: true, deletedAt: true } },
  poll: {
    select: {
      id: true,
      allowMultiple: true,
      options: {
        select: { id: true, text: true, voteCount: true },
        orderBy: { position: 'asc' },
      },
    },
  },
} satisfies Prisma.MessageSelect;
type MessageRow = Prisma.MessageGetPayload<{ select: typeof messageSelect }>;

interface Metadata {
  clientId?: string;
  mentionsAll?: boolean;
  system?: { event: string; targetId?: string };
}
const meta = (row: { metadata: unknown }) => (row.metadata ?? {}) as Metadata;

const messageNotFound = () =>
  new NotFoundException({ code: 'message_not_found', message: 'This message is no longer here.' });

const PREVIEW: Record<string, string> = { IMAGE: '📷', VOICE: '🎤', POLL: '📊' };

/** Reading and writing the messages of a chat. */
@Injectable()
export class MessagesService {
  private readonly maxBytes: number;

  constructor(
    private readonly prisma: PrismaService,
    private readonly access: ChatAccessService,
    private readonly summaries: UserSummaryService,
    private readonly blocks: BlocksService,
    private readonly reports: ReportsService,
    private readonly uploads: ImageUploadsService,
    private readonly storage: ObjectStorage,
    private readonly push: PushService,
    private readonly bus: RealtimeBus,
    config: ConfigService<Env, true>,
  ) {
    this.maxBytes = config.get('MAX_UPLOAD_BYTES', { infer: true });
  }

  /** A signed slot for a picture or a voice note. */
  async mediaTicket(userId: string, contentType: string, sizeBytes: number) {
    if ((VOICE_TYPES as readonly string[]).includes(contentType)) {
      if (sizeBytes > this.maxBytes)
        throw new BadRequestException({
          code: 'photo_too_large',
          message: 'This file is too big.',
        });
      const key = `users/${userId}/${CHAT_VOICE_FOLDER}/${randomUUID()}.m4a`;
      return this.storage.createUpload({ key, contentType, maxBytes: this.maxBytes });
    }
    return this.uploads.createTicket(
      userId,
      CHAT_IMAGE_FOLDER,
      contentType as 'image/jpeg',
      sizeBytes,
    );
  }

  async list(viewerId: string, conversationId: string, query: MessagesQuery) {
    await this.access.room(viewerId, conversationId);
    const newer = query.after !== undefined;
    const rows = await this.prisma.message.findMany({
      where: {
        AND: [
          { conversationId },
          this.visibleSender(viewerId),
          // Ids are time-ordered, so "older than" is simply a smaller id.
          ...(query.before ? [{ id: { lt: query.before } }] : []),
          ...(query.after ? [{ id: { gt: query.after } }] : []),
        ],
      },
      orderBy: { id: newer ? 'asc' : 'desc' },
      take: query.limit + 1,
      select: messageSelect,
    });
    const slice = rows.slice(0, query.limit);
    return {
      items: await this.present(viewerId, newer ? slice.reverse() : slice),
      hasMore: rows.length > query.limit,
    };
  }

  async one(viewerId: string, conversationId: string, messageId: string): Promise<MessageResponse> {
    await this.access.room(viewerId, conversationId);
    const [message] = await this.present(viewerId, [
      await this.find(viewerId, conversationId, messageId),
    ]);
    return message!;
  }

  async send(userId: string, conversationId: string, input: SendMessageInput) {
    const room = await this.access.room(userId, conversationId);
    if (room.closedReason)
      throw new ForbiddenException({
        code: 'cannot_send',
        message: 'You cannot send messages in this chat.',
        details: { reason: room.closedReason },
      });

    // A retry of the same tap returns the message that already went.
    if (input.clientId) {
      const sent = await this.prisma.message.findFirst({
        where: {
          conversationId,
          senderId: userId,
          metadata: { path: ['clientId'], equals: input.clientId },
        },
        select: messageSelect,
      });
      if (sent) return (await this.present(userId, [sent]))[0]!;
    }
    if (input.replyToId) await this.find(userId, conversationId, input.replyToId);

    const mediaKey = await this.verifiedMedia(userId, input);
    const mentionsAll =
      /(^|\s)@all\b/i.test(input.body) &&
      (room.isAdmin || room.type === 'GROUP' || room.type === 'PLAN');
    const metadata: Metadata = {
      ...(input.clientId ? { clientId: input.clientId } : {}),
      ...(mentionsAll ? { mentionsAll } : {}),
    };

    const row = await this.prisma.$transaction(async (tx) => {
      const created = await tx.message.create({
        data: {
          conversationId,
          senderId: userId,
          kind: input.kind,
          body: input.body || null,
          mediaKey,
          mediaDurationMs: input.kind === 'VOICE' ? input.durationMs : null,
          replyToId: input.replyToId ?? null,
          metadata: metadata as Prisma.InputJsonValue,
          ...(input.kind === 'POLL' && input.poll
            ? {
                poll: {
                  create: {
                    allowMultiple: input.poll.allowMultiple,
                    options: {
                      create: input.poll.options.map((text, position) => ({ text, position })),
                    },
                  },
                },
              }
            : {}),
        },
        select: messageSelect,
      });
      await tx.conversation.update({
        where: { id: conversationId },
        data: { lastMessageAt: created.createdAt },
        select: { id: true },
      });
      // Sending means having seen everything up to here.
      await tx.conversationMember.upsert({
        where: { conversationId_userId: { conversationId, userId } },
        create: {
          conversationId,
          userId,
          lastReadMessageId: created.id,
          lastReadAt: created.createdAt,
        },
        update: { lastReadMessageId: created.id, lastReadAt: created.createdAt },
      });
      return created;
    });

    await this.announce(userId, room, row, mentionsAll);
    return (await this.present(userId, [row]))[0]!;
  }

  async remove(userId: string, conversationId: string, messageId: string): Promise<void> {
    const room = await this.access.room(userId, conversationId);
    const removed = await this.prisma.message.updateMany({
      where: {
        id: messageId,
        conversationId,
        deletedAt: null,
        kind: { not: 'SYSTEM' },
        ...(room.isAdmin ? {} : { senderId: userId }),
      },
      data: { deletedAt: new Date() },
    });
    if (removed.count === 0) throw messageNotFound();
    this.changed(conversationId, messageId);
  }

  async react(
    userId: string,
    conversationId: string,
    messageId: string,
    emoji: string,
    on: boolean,
  ) {
    await this.access.room(userId, conversationId);
    const row = await this.find(userId, conversationId, messageId);
    if (row.deletedAt || row.kind === 'SYSTEM') throw messageNotFound();
    if (on)
      await this.prisma.messageReaction.createMany({
        data: [{ messageId, userId, emoji }],
        skipDuplicates: true,
      });
    else await this.prisma.messageReaction.deleteMany({ where: { messageId, userId, emoji } });
    this.changed(conversationId, messageId);
    return this.one(userId, conversationId, messageId);
  }

  async vote(userId: string, conversationId: string, messageId: string, optionIds: string[]) {
    await this.access.room(userId, conversationId);
    const row = await this.find(userId, conversationId, messageId);
    const poll = row.poll;
    if (!poll || row.deletedAt)
      throw new NotFoundException({ code: 'poll_not_found', message: 'This message has no poll.' });
    await this.prisma.$transaction((tx) => castVote(tx, userId, poll, [...new Set(optionIds)]));
    this.changed(conversationId, messageId);
    return this.one(userId, conversationId, messageId);
  }

  async report(
    userId: string,
    conversationId: string,
    messageId: string,
    reason: string,
    details?: string,
  ): Promise<void> {
    await this.access.room(userId, conversationId);
    const row = await this.find(userId, conversationId, messageId);
    if (row.senderId === userId || !row.senderId)
      throw new BadRequestException({
        code: 'cannot_report_self',
        message: 'You cannot report this message.',
      });
    await this.reports.file(userId, 'MESSAGE', messageId, reason, details);
  }

  /** A line like "Sara added Bilal", written by the app itself. */
  async system(conversationId: string, actorId: string, event: string, targetId?: string) {
    const row = await this.prisma.message.create({
      data: {
        conversationId,
        senderId: actorId,
        kind: 'SYSTEM',
        metadata: { system: { event, targetId } } as Prisma.InputJsonValue,
      },
      select: { id: true, createdAt: true },
    });
    await this.prisma.conversation.update({
      where: { id: conversationId },
      data: { lastMessageAt: row.createdAt },
      select: { id: true },
    });
    this.bus.publish({
      room: conversationId,
      event: { type: 'message', conversationId, messageId: row.id },
    });
  }

  // ── Internals ───────────────────────────────────────────────────────────────────

  /** A block hides the other person's messages wherever both of you are. */
  private visibleSender(viewerId: string): Prisma.MessageWhereInput {
    return { OR: [{ senderId: null }, { sender: this.blocks.visibleTo(viewerId) }] };
  }

  private async find(viewerId: string, conversationId: string, messageId: string) {
    const row = await this.prisma.message.findFirst({
      where: { AND: [{ id: messageId, conversationId }, this.visibleSender(viewerId)] },
      select: messageSelect,
    });
    if (!row) throw messageNotFound();
    return row;
  }

  private async verifiedMedia(userId: string, input: SendMessageInput): Promise<string | null> {
    if (!input.mediaKey) return null;
    if (input.kind === 'IMAGE')
      return this.uploads.verify(userId, CHAT_IMAGE_FOLDER, input.mediaKey);
    if (input.kind !== 'VOICE') return null;
    const own = input.mediaKey.startsWith(`users/${userId}/${CHAT_VOICE_FOLDER}/`);
    const stored = own ? await this.storage.head(input.mediaKey) : null;
    if (
      !stored ||
      stored.size > this.maxBytes ||
      !(VOICE_TYPES as readonly string[]).includes(stored.contentType ?? '')
    )
      throw new BadRequestException({
        code: 'photo_not_uploaded',
        message: 'Upload the recording first.',
      });
    return input.mediaKey;
  }

  private changed(conversationId: string, messageId: string): void {
    this.bus.publish({
      room: conversationId,
      event: { type: 'changed', conversationId, messageId },
    });
  }

  /** Tells open apps, then the phones of people who are not muting this chat. */
  private async announce(senderId: string, room: Room, row: MessageRow, mentionsAll: boolean) {
    const conversationId = room.id;
    this.bus.publish({
      room: conversationId,
      event: { type: 'message', conversationId, messageId: row.id },
    });
    const audience = (await this.access.audience(conversationId)).filter((id) => id !== senderId);
    if (audience.length === 0) return;
    // A circle's list is refreshed when it is opened; smaller chats update at once.
    if (room.type !== 'COMMUNITY')
      this.bus.publish({ userIds: audience, event: { type: 'inbox', conversationId } });
    // Someone who has not opened this chat yet still needs a place to keep their read position,
    // dated just before this message so that it counts as new to them.
    if (room.type === 'PLAN') {
      const joinedAt = new Date(row.createdAt.getTime() - 1);
      await this.prisma.conversationMember.createMany({
        data: audience.map((userId) => ({ conversationId, userId, joinedAt })),
        skipDuplicates: true,
      });
    }

    const [muted, blocked, sender] = await Promise.all([
      this.prisma.conversationMember.findMany({
        where: { conversationId, mutedUntil: { gt: new Date() } },
        select: { userId: true },
      }),
      this.prisma.block.findMany({
        where: { OR: [{ blockerId: senderId }, { blockedId: senderId }] },
        select: { blockerId: true, blockedId: true },
      }),
      this.prisma.user.findUniqueOrThrow({
        where: { id: senderId },
        select: { displayName: true },
      }),
    ]);
    const quiet = new Set([
      ...muted.map((m) => m.userId),
      ...blocked.map((b) => (b.blockerId === senderId ? b.blockedId : b.blockerId)),
    ]);
    const words =
      row.kind === 'TEXT' ? (row.body ?? '') : `${PREVIEW[row.kind] ?? ''} ${row.body ?? ''}`;
    const preview = words.trim().slice(0, 160);
    const direct = room.type === 'DIRECT';
    this.push.send({
      userIds: audience.filter((id) => !quiet.has(id)),
      category: mentionsAll ? 'allMention' : 'messages',
      content: () => ({
        title: direct ? sender.displayName : room.title,
        body: direct ? preview : `${sender.displayName}: ${preview}`,
      }),
      data: { route: `/chats/${conversationId}` },
    });
  }

  /** A fixed number of queries for a page of messages, however many it holds. */
  /** Who among these senders runs the circle or event the chat belongs to. */
  private async staffAmong(
    conversationId: string,
    userIds: string[],
  ): Promise<Map<string, 'admin' | 'host'>> {
    const chat = await this.prisma.conversation.findUnique({
      where: { id: conversationId },
      select: { type: true, communityId: true, eventId: true },
    });
    if (chat?.type === 'COMMUNITY') {
      const rows = await this.prisma.communityMember.findMany({
        where: { communityId: chat.communityId!, userId: { in: userIds }, role: { not: 'MEMBER' } },
        select: { userId: true },
      });
      return new Map(rows.map((r) => [r.userId, 'admin']));
    }
    if (chat?.type === 'EVENT') {
      const event = await this.prisma.event.findUnique({
        where: { id: chat.eventId! },
        select: {
          hostId: true,
          coHosts: { where: { status: 'JOINED' }, select: { userId: true } },
        },
      });
      const hosts = [event?.hostId, ...(event?.coHosts.map((h) => h.userId) ?? [])];
      return new Map(hosts.flatMap((id) => (id ? [[id, 'host'] as const] : [])));
    }
    return new Map();
  }

  private async present(viewerId: string, rows: MessageRow[]): Promise<MessageResponse[]> {
    if (rows.length === 0) return [];
    const ids = rows.map((r) => r.id);
    const pollIds = rows.flatMap((r) => (r.poll ? [r.poll.id] : []));
    const people = await this.summaries.summaries([
      ...new Set(
        rows.flatMap((r) =>
          [r.senderId, r.replyTo?.senderId, meta(r).system?.targetId].filter(
            (x): x is string => typeof x === 'string',
          ),
        ),
      ),
    ]);
    const senders = [...new Set(rows.flatMap((r) => (r.senderId ? [r.senderId] : [])))];
    const [staff, reactions, mine, votes] = await Promise.all([
      this.staffAmong(rows[0]!.conversationId, senders),
      this.prisma.messageReaction.groupBy({
        by: ['messageId', 'emoji'],
        where: { messageId: { in: ids } },
        _count: { userId: true },
      }),
      this.prisma.messageReaction.findMany({
        where: { messageId: { in: ids }, userId: viewerId },
        select: { messageId: true, emoji: true },
      }),
      pollIds.length === 0
        ? []
        : this.prisma.pollVote.findMany({
            where: { userId: viewerId, option: { pollId: { in: pollIds } } },
            select: { optionId: true },
          }),
    ]);
    const reacted = new Set(mine.map((r) => `${r.messageId}:${r.emoji}`));
    const voted = new Set(votes.map((v) => v.optionId));
    const urls = new Map(
      await Promise.all(
        rows
          .filter((r) => r.mediaKey && !r.deletedAt)
          .map(async (r) => [r.id, await this.uploads.url(r.mediaKey!)] as const),
      ),
    );
    const name = (id?: string | null) => (id ? (people.get(id)?.displayName ?? null) : null);

    return rows.map((row) => {
      const gone = row.deletedAt !== null;
      const system = meta(row).system;
      const sender: UserSummary | null = row.senderId ? (people.get(row.senderId) ?? null) : null;
      return {
        id: row.id,
        conversationId: row.conversationId,
        kind: row.kind,
        body: gone ? '' : (row.body ?? ''),
        mediaUrl: urls.get(row.id) ?? null,
        durationMs: gone ? null : row.mediaDurationMs,
        sender,
        senderRole: (!gone && row.senderId && staff.get(row.senderId)) || null,
        isMine: row.senderId === viewerId,
        deleted: gone,
        mentionsAll: !gone && meta(row).mentionsAll === true,
        createdAt: row.createdAt.toISOString(),
        replyTo:
          row.replyTo && !gone
            ? {
                id: row.replyTo.id,
                text: row.replyTo.deletedAt ? '' : (row.replyTo.body ?? '').slice(0, 120),
                senderName: name(row.replyTo.senderId),
              }
            : null,
        reactions: gone
          ? []
          : reactions
              .filter((r) => r.messageId === row.id)
              .map((r) => ({
                emoji: r.emoji,
                count: r._count.userId,
                mine: reacted.has(`${row.id}:${r.emoji}`),
              })),
        poll: row.poll && !gone ? toPoll(row.poll, voted) : null,
        system: system
          ? {
              event: system.event,
              actorName: name(row.senderId),
              targetName: name(system.targetId),
            }
          : null,
      };
    });
  }
}
