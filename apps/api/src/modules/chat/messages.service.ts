import { randomUUID } from 'node:crypto';
import {
  BadRequestException,
  ForbiddenException,
  HttpException,
  HttpStatus,
  Injectable,
  Logger,
  NotFoundException,
  type OnModuleDestroy,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { isUniqueViolation } from '../../common/prisma/errors.js';
import { plainPattern } from '../../common/prisma/search.js';
import type { Env } from '../../config/env.schema.js';
import { type GameType, Prisma } from '../../generated/prisma/client.js';
import { CacheService } from '../../infrastructure/cache/cache.service.js';
import { PrismaService } from '../../infrastructure/prisma/prisma.service.js';
import {
  ALLOWED_VIDEO_TYPES,
  type AllowedVideoType,
  ObjectStorage,
} from '../../infrastructure/storage/object-storage.js';
import { type UserSummary, UserSummaryService } from '../directory/user-summary.service.js';
import { BlocksService } from '../friends/blocks.service.js';
import { ReportsService } from '../friends/reports.service.js';
import { castVote } from '../posts/poll-vote.js';
import { toPoll } from '../posts/posts.mapper.js';
import { isGroupGame } from '../games/rules/kinds.js';
import { PushService } from '../push/push.service.js';
import { gameName, pushText } from '../push/push.templates.js';
import { ImageUploadsService } from '../uploads/image-uploads.service.js';
import { VideoUploadsService } from '../uploads/video-uploads.service.js';
import { ChatAccessService, MAX_AUDIENCE, type Room } from './chat-access.service.js';
import {
  CHAT_IMAGE_FOLDER,
  CHAT_VIDEO_FOLDER,
  CHAT_VOICE_FOLDER,
  type GameCard,
  type MessageResponse,
  type MessagesQuery,
  type SearchMessagesQuery,
  type SendMessageInput,
  VOICE_TYPES,
} from './chat.schemas.js';
import { RealtimeBus } from '../../infrastructure/realtime/realtime.bus.js';

/** How many players a card shows. */
const GAME_FACES = 5;

/**
 * In a chat with more people than this, a message is not told to each of them: whoever has the chat
 * open hears it, and the phones of the others ring once in a while instead of every time.
 */
const CROWD = 200;
const CROWD_RINGS_EVERY_S = 120;
const LOUNGE_RINGS_EVERY_S = 600;
/** Nobody can drown a whole city. */
const LOUNGE_MESSAGES_PER_MINUTE = 10;
/** A Lounge moves up the list at most this often, so that everyone writing does not wait in line. */
const LOUNGE_BUMP_MS = 5_000;
/** Many reactions to one message are told together. */
const CHANGED_WAIT_MS = 400;
/** A search looks at this many messages at most, and goes on from there with the next page. */
const SEARCHED = 20_000;

const messageSelect = {
  id: true,
  conversationId: true,
  senderId: true,
  kind: true,
  body: true,
  mediaKey: true,
  mediaDurationMs: true,
  posterKey: true,
  gifUrl: true,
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
  game: {
    select: {
      id: true,
      type: true,
      status: true,
      options: true,
      createdById: true,
      turnUserId: true,
      players: {
        select: { userId: true, result: true, score: true },
        // The best of a finished group game, otherwise the order they sat down in.
        orderBy: [{ score: 'desc' }, { seat: 'asc' }],
      },
    },
  },
} satisfies Prisma.MessageSelect;
type MessageRow = Prisma.MessageGetPayload<{ select: typeof messageSelect }>;

interface Metadata {
  mentionsAll?: boolean;
  system?: { event: string; targetId?: string };
}
const isVideoType = (type: string): type is AllowedVideoType =>
  (ALLOWED_VIDEO_TYPES as readonly string[]).includes(type);
const meta = (row: { metadata: unknown }) => (row.metadata ?? {}) as Metadata;

const messageNotFound = () =>
  new NotFoundException({ code: 'message_not_found', message: 'This message is no longer here.' });

function toGameCard(
  game: NonNullable<MessageRow['game']>,
  people: Map<string, UserSummary>,
  joined: boolean,
): GameCard {
  const { clock } = (game.options ?? {}) as { clock?: string };
  return {
    id: game.id,
    type: game.type,
    status: game.status,
    clock: clock ?? null,
    createdById: game.createdById,
    turnUserId: game.turnUserId,
    players: game.players.slice(0, GAME_FACES).flatMap(({ userId, result, score }) => {
      const user = people.get(userId);
      return user ? [{ user, result, score }] : [];
    }),
    playerCount: game.players.length,
    joined,
  };
}

const PREVIEW: Record<string, string> = {
  IMAGE: '📷',
  VOICE: '🎤',
  VIDEO: '🎬',
  GIF: 'GIF',
  POLL: '📊',
};

/** Reading and writing the messages of a chat. */
@Injectable()
export class MessagesService implements OnModuleDestroy {
  private readonly logger = new Logger(MessagesService.name);
  private readonly maxBytes: number;
  /** Messages that changed a moment ago and will be told about in a moment. */
  private readonly changing = new Map<string, NodeJS.Timeout>();

  constructor(
    private readonly prisma: PrismaService,
    private readonly access: ChatAccessService,
    private readonly summaries: UserSummaryService,
    private readonly blocks: BlocksService,
    private readonly reports: ReportsService,
    private readonly uploads: ImageUploadsService,
    private readonly videos: VideoUploadsService,
    private readonly storage: ObjectStorage,
    private readonly push: PushService,
    private readonly bus: RealtimeBus,
    private readonly cache: CacheService,
    config: ConfigService<Env, true>,
  ) {
    this.maxBytes = config.get('MAX_UPLOAD_BYTES', { infer: true });
  }

  onModuleDestroy(): void {
    for (const timer of this.changing.values()) clearTimeout(timer);
    this.changing.clear();
  }

  /** A signed slot for a picture, a video or a voice note. */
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
    if (isVideoType(contentType))
      return this.videos.createTicket(userId, CHAT_VIDEO_FOLDER, contentType, sizeBytes);
    return this.uploads.createTicket(
      userId,
      CHAT_IMAGE_FOLDER,
      contentType as 'image/jpeg',
      sizeBytes,
    );
  }

  async list(viewerId: string, conversationId: string, query: MessagesQuery) {
    const { clearedAt } = await this.access.room(viewerId, conversationId);
    const newer = query.after !== undefined;
    const rows = await this.prisma.message.findMany({
      where: {
        AND: [
          { conversationId },
          this.visibleSender(viewerId),
          ...(clearedAt ? [{ createdAt: { gt: clearedAt } }] : []),
          // Ids are time-ordered, so "older than" is simply a smaller id.
          ...(query.before ? [{ id: { lt: query.before } }] : []),
          ...(query.until ? [{ id: { lte: query.until } }] : []),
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

  /**
   * "Search this chat", newest first. It reads the chat backwards for a fixed stretch, which the
   * index on (chat, id) makes cheap, rather than keeping a word index over every message ever sent.
   */
  async search(viewerId: string, conversationId: string, query: SearchMessagesQuery) {
    const { clearedAt } = await this.access.room(viewerId, conversationId);
    const pattern = `%${plainPattern(query.q)}%`;
    const found = await this.prisma.$queryRaw<{ id: string }[]>`
      SELECT m."id" FROM (
        SELECT "id", "body", "kind", "senderId", "createdAt", "deletedAt" FROM "messages"
        WHERE "conversationId" = ${conversationId}::uuid
          ${query.before ? Prisma.sql`AND "id" < ${query.before}::uuid` : Prisma.empty}
        ORDER BY "id" DESC
        LIMIT ${SEARCHED}
      ) m
      WHERE m."deletedAt" IS NULL AND m."kind" <> 'SYSTEM' AND m."body" ILIKE ${pattern}
        ${clearedAt ? Prisma.sql`AND m."createdAt" > ${clearedAt}` : Prisma.empty}
        AND NOT EXISTS (
          SELECT 1 FROM "blocks" b
          WHERE (b."blockerId" = ${viewerId}::uuid AND b."blockedId" = m."senderId")
             OR (b."blockedId" = ${viewerId}::uuid AND b."blockerId" = m."senderId")
        )
      ORDER BY m."id" DESC
      LIMIT ${query.limit + 1}`;
    const rows = await this.prisma.message.findMany({
      where: { id: { in: found.slice(0, query.limit).map((f) => f.id) } },
      orderBy: { id: 'desc' },
      select: messageSelect,
    });
    return { items: await this.present(viewerId, rows), hasMore: found.length > query.limit };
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
    const before = await this.alreadySent(userId, conversationId, input.clientId);
    if (before) return before;
    if (room.type === 'CIRCLE') await this.notTooFast(userId, conversationId);
    if (input.replyToId) await this.find(userId, conversationId, input.replyToId);

    const mediaKey = await this.verifiedMedia(userId, input);
    const posterKey =
      input.kind === 'VIDEO' && input.posterKey
        ? await this.uploads.verify(userId, CHAT_IMAGE_FOLDER, input.posterKey)
        : null;
    const mentionsAll =
      /(^|\s)@all\b/i.test(input.body) &&
      (room.isAdmin || room.type === 'GROUP' || room.type === 'PLAN');
    const metadata: Metadata = mentionsAll ? { mentionsAll } : {};

    const saving = this.prisma.$transaction((tx) =>
      this.write(tx, userId, room, {
        clientId: input.clientId ?? null,
        kind: input.kind,
        body: input.body || null,
        mediaKey,
        mediaDurationMs: ['VOICE', 'VIDEO'].includes(input.kind) ? input.durationMs : null,
        posterKey,
        gifUrl: input.kind === 'GIF' ? input.gifUrl : null,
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
      }),
    );
    let row: MessageRow;
    try {
      row = await saving;
    } catch (error) {
      // The retry overtook the first try: the unique index let one of them in.
      const sent = isUniqueViolation(error)
        ? await this.alreadySent(userId, conversationId, input.clientId)
        : null;
      if (!sent) throw error;
      return sent;
    }

    return this.tell(userId, room, row, mentionsAll);
  }

  /** Puts the card of a new game into the chat and tells the others about the challenge. */
  async postGame(
    userId: string,
    room: Room,
    game: { type: GameType; options: Prisma.InputJsonValue },
  ): Promise<MessageResponse> {
    const row = await this.prisma.$transaction((tx) =>
      this.write(tx, userId, room, {
        kind: 'GAME',
        game: {
          create: {
            conversationId: room.id,
            type: game.type,
            options: game.options,
            createdById: userId,
            players: { create: { userId, seat: 0 } },
          },
        },
      }),
    );
    return this.tell(userId, room, row, false);
  }

  async remove(userId: string, conversationId: string, messageId: string): Promise<void> {
    const room = await this.access.room(userId, conversationId);
    const removed = await this.prisma.message.updateMany({
      where: {
        id: messageId,
        conversationId,
        deletedAt: null,
        // A game is cancelled or given up, not deleted from under the other player.
        kind: { notIn: ['SYSTEM', 'GAME'] },
        ...(room.isAdmin ? {} : { senderId: userId }),
      },
      data: { deletedAt: new Date() },
    });
    if (removed.count === 0) throw messageNotFound();
    this.changed(messageId);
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
    this.changed(messageId);
    return this.one(userId, conversationId, messageId);
  }

  async vote(userId: string, conversationId: string, messageId: string, optionIds: string[]) {
    await this.access.room(userId, conversationId);
    const row = await this.find(userId, conversationId, messageId);
    const poll = row.poll;
    if (!poll || row.deletedAt)
      throw new NotFoundException({ code: 'poll_not_found', message: 'This message has no poll.' });
    await this.prisma.$transaction((tx) => castVote(tx, userId, poll, [...new Set(optionIds)]));
    this.changed(messageId);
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
  async system(
    conversationId: string,
    actorId: string | null,
    event: string,
    { targetId, durationMs }: { targetId?: string; durationMs?: number } = {},
  ) {
    const row = await this.prisma.message.create({
      data: {
        conversationId,
        senderId: actorId,
        kind: 'SYSTEM',
        mediaDurationMs: durationMs,
        metadata: { system: { event, targetId } } as Prisma.InputJsonValue,
      },
      select: messageSelect,
    });
    await this.prisma.conversation.update({
      where: { id: conversationId },
      data: { lastMessageAt: row.createdAt },
      select: { id: true },
    });
    this.toRoom('message', (await this.present(null, [row]))[0]!);
  }

  // ── Internals ───────────────────────────────────────────────────────────────────

  /** A message, the chat's place in the list, and the sender's own read position, all or nothing. */
  private async write(
    tx: Prisma.TransactionClient,
    userId: string,
    { id: conversationId, type }: Pick<Room, 'id' | 'type'>,
    data: Omit<Prisma.MessageUncheckedCreateInput, 'conversationId' | 'senderId'>,
  ): Promise<MessageRow> {
    const created = await tx.message.create({
      data: { ...data, conversationId, senderId: userId },
      select: messageSelect,
    });
    const lately = new Date(created.createdAt.getTime() - LOUNGE_BUMP_MS);
    await tx.conversation.updateMany({
      where: {
        id: conversationId,
        ...(type === 'CIRCLE'
          ? { OR: [{ lastMessageAt: null }, { lastMessageAt: { lt: lately } }] }
          : {}),
      },
      data: { lastMessageAt: created.createdAt },
    });
    // Back on the list of whoever had deleted this chat. Only these kinds can leave a list, and
    // they are small; a big event is never searched here.
    if (type === 'DIRECT' || type === 'GROUP' || type === 'PLAN')
      await tx.conversationMember.updateMany({
        where: { conversationId, hidden: true },
        data: { hidden: false },
      });
    // Sending means having seen everything up to here.
    const seen = { lastReadMessageId: created.id, lastReadAt: created.createdAt };
    await tx.conversationMember.upsert({
      where: { conversationId_userId: { conversationId, userId } },
      create: { conversationId, userId, ...seen },
      update: seen,
    });
    return created;
  }

  private async alreadySent(userId: string, conversationId: string, clientId?: string) {
    if (!clientId) return null;
    const sent = await this.prisma.message.findFirst({
      where: { senderId: userId, clientId, conversationId },
      select: messageSelect,
    });
    return sent ? (await this.present(userId, [sent]))[0]! : null;
  }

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
    if (input.kind === 'VIDEO')
      return this.videos.verify(userId, CHAT_VIDEO_FOLDER, input.mediaKey);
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

  /** A message looks different now. Told a moment later, once for everything that happens till then. */
  changed(messageId: string): void {
    if (this.changing.has(messageId)) return;
    const timer = setTimeout(() => {
      this.changing.delete(messageId);
      this.tellChanged(messageId).catch((error: unknown) =>
        this.logger.warn(`Change not told: ${String(error)}`),
      );
    }, CHANGED_WAIT_MS);
    timer.unref();
    this.changing.set(messageId, timer);
  }

  private async tellChanged(messageId: string): Promise<void> {
    const row = await this.prisma.message.findUnique({
      where: { id: messageId },
      select: messageSelect,
    });
    if (row) this.toRoom('changed', (await this.present(null, [row]))[0]!);
  }

  /** To everybody who has the chat open, as anybody would see it. */
  private toRoom(type: 'message' | 'changed', message: MessageResponse): void {
    const { conversationId, id: messageId } = message;
    this.bus.publish({
      room: conversationId,
      event: { type, conversationId, messageId, message },
    });
  }

  private async notTooFast(userId: string, conversationId: string): Promise<void> {
    const said = await this.cache.increment(`lounge-said:${conversationId}:${userId}`, 60);
    if ((said ?? 0) > LOUNGE_MESSAGES_PER_MINUTE)
      throw new HttpException(
        { code: 'slow_down', message: 'You are writing very fast. Wait a moment.' },
        HttpStatus.TOO_MANY_REQUESTS,
      );
  }

  /** Tells open apps and phones about a new message. Returns it as its sender sees it. */
  private async tell(
    senderId: string,
    room: Room,
    row: MessageRow,
    mentionsAll: boolean,
  ): Promise<MessageResponse> {
    const message = (await this.present(null, [row]))[0]!;
    this.toRoom('message', message);
    if (room.type === 'CIRCLE') await this.ringLounge(senderId, room, row);
    else await this.ring(senderId, room, row, mentionsAll);
    return {
      ...message,
      isMine: true,
      game: message.game && { ...message.game, joined: true },
    };
  }

  /** The apps, then the phones, of the people who are not muting this chat. */
  private async ring(senderId: string, room: Room, row: MessageRow, mentionsAll: boolean) {
    const conversationId = room.id;
    const audience = (await this.access.audience(conversationId)).filter((id) => id !== senderId);
    if (audience.length === 0) return;
    if (audience.length <= CROWD)
      this.bus.publish({ userIds: audience, event: { type: 'inbox', conversationId } });
    else if (!room.isAdmin && !(await this.ringsNow(conversationId, CROWD_RINGS_EVERY_S))) return;
    // Someone who has not opened this chat yet still needs a place to keep their read position,
    // dated just before this message so that it counts as new to them.
    if (room.type === 'PLAN') {
      const joinedAt = new Date(row.createdAt.getTime() - 1);
      await this.prisma.conversationMember.createMany({
        data: audience.map((userId) => ({ conversationId, userId, joinedAt })),
        skipDuplicates: true,
      });
    }

    const [muted, blocked] = await Promise.all([
      this.prisma.conversationMember.findMany({
        where: { conversationId, mutedUntil: { gt: new Date() } },
        select: { userId: true },
      }),
      this.blocks.hiddenFrom(senderId),
    ]);
    const quiet = new Set([...muted.map((m) => m.userId), ...blocked]);
    await this.pushTo(
      audience.filter((id) => !quiet.has(id)),
      senderId,
      room,
      row,
      mentionsAll,
    );
  }

  /**
   * A Lounge is a whole city. An answer reaches the one who was answered; those who asked to hear the
   * Lounge are told now and then that people are talking; nobody else is.
   */
  private async ringLounge(senderId: string, room: Room, row: MessageRow): Promise<void> {
    const mayHear = {
      conversationId: room.id,
      user: {
        ...this.blocks.visibleTo(senderId),
        communityMemberships: { some: { communityId: room.refId, status: 'ACTIVE' as const } },
      },
      OR: [{ mutedUntil: null }, { mutedUntil: { lt: new Date() } }],
    };
    const answered = row.replyTo?.senderId;
    const people = answered && answered !== senderId ? [answered] : [];
    const [one, many] = await Promise.all([
      people.length === 0
        ? []
        : this.prisma.conversationMember.findMany({
            where: { ...mayHear, userId: { in: people } },
            select: { userId: true },
          }),
      (await this.ringsNow(room.id, LOUNGE_RINGS_EVERY_S))
        ? this.prisma.conversationMember.findMany({
            where: { ...mayHear, alertsOn: true, userId: { not: senderId } },
            take: MAX_AUDIENCE,
            select: { userId: true },
          })
        : [],
    ]);
    const listening = new Set([...one, ...many].map((m) => m.userId));
    await this.pushTo([...listening], senderId, room, row, false);
  }

  /** Has it been long enough since the last time? Without Redis nobody can tell, so it stays quiet. */
  private async ringsNow(conversationId: string, everySeconds: number): Promise<boolean> {
    return (await this.cache.increment(`chat-ring:${conversationId}`, everySeconds)) === 1;
  }

  private async pushTo(
    userIds: string[],
    senderId: string,
    room: Room,
    row: MessageRow,
    mentionsAll: boolean,
  ): Promise<void> {
    if (userIds.length === 0) return;
    const { displayName: person } = await this.prisma.user.findUniqueOrThrow({
      where: { id: senderId },
      select: { displayName: true },
    });
    const words =
      row.kind === 'TEXT' ? (row.body ?? '') : `${PREVIEW[row.kind] ?? ''} ${row.body ?? ''}`;
    const preview = words.trim().slice(0, 160);
    const direct = room.type === 'DIRECT';
    const title = direct ? person : room.title;
    const data = { route: `/chats/${room.id}` };
    const game = row.game?.type;
    if (game)
      this.push.send({
        userIds,
        category: 'games',
        content: (language) => ({
          title,
          body: pushText(
            isGroupGame(game) ? 'game_lobby' : 'game_challenge',
            { person, name: gameName(game, language) },
            language,
          ),
        }),
        data,
      });
    else
      this.push.send({
        userIds,
        category: mentionsAll ? 'allMention' : 'messages',
        content: () => ({ title, body: direct ? preview : `${person}: ${preview}` }),
        data,
      });
  }

  /** Who runs the event the chat belongs to: they are marked beside their messages. */
  private async hostsOf(conversationId: string): Promise<Set<string>> {
    const chat = await this.prisma.conversation.findUnique({
      where: { id: conversationId },
      select: { type: true, eventId: true },
    });
    return new Set(
      chat?.type === 'EVENT'
        ? await this.access.runners({ type: 'EVENT', refId: chat.eventId })
        : [],
    );
  }

  /**
   * A fixed number of queries for a page of messages, however many it holds. Without a viewer they
   * come out as anybody sees them: nothing is mine, and I have not reacted, voted or joined.
   */
  private async present(viewerId: string | null, rows: MessageRow[]): Promise<MessageResponse[]> {
    if (rows.length === 0) return [];
    const ids = rows.map((r) => r.id);
    const pollIds = rows.flatMap((r) => (r.poll ? [r.poll.id] : []));
    const people = await this.summaries.summaries([
      ...new Set(
        rows.flatMap((r) =>
          [
            r.senderId,
            r.replyTo?.senderId,
            meta(r).system?.targetId,
            ...(r.game?.players.map((p) => p.userId) ?? []),
          ].filter((x): x is string => typeof x === 'string'),
        ),
      ),
    ]);
    const gameIds = rows.flatMap((r) => (r.game ? [r.game.id] : []));
    const [hosts, reactions, mine, votes, joined] = await Promise.all([
      this.hostsOf(rows[0]!.conversationId),
      this.prisma.messageReaction.groupBy({
        by: ['messageId', 'emoji'],
        where: { messageId: { in: ids } },
        _count: { userId: true },
      }),
      !viewerId
        ? []
        : this.prisma.messageReaction.findMany({
            where: { messageId: { in: ids }, userId: viewerId },
            select: { messageId: true, emoji: true },
          }),
      !viewerId || pollIds.length === 0
        ? []
        : this.prisma.pollVote.findMany({
            where: { userId: viewerId, option: { pollId: { in: pollIds } } },
            select: { optionId: true },
          }),
      !viewerId || gameIds.length === 0
        ? []
        : this.prisma.gamePlayer.findMany({
            where: { userId: viewerId, sessionId: { in: gameIds } },
            select: { sessionId: true },
          }),
    ]);
    const playing = new Set(joined.map((j) => j.sessionId));
    const reacted = new Set(mine.map((r) => `${r.messageId}:${r.emoji}`));
    const voted = new Set(votes.map((v) => v.optionId));
    const signed = async (key: 'mediaKey' | 'posterKey') =>
      new Map(
        await Promise.all(
          rows
            .filter((r) => r[key] && !r.deletedAt)
            .map(async (r) => [r.id, await this.uploads.url(r[key]!)] as const),
        ),
      );
    const [urls, posters] = await Promise.all([signed('mediaKey'), signed('posterKey')]);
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
        mediaUrl: urls.get(row.id) ?? (gone ? null : row.gifUrl),
        posterUrl: posters.get(row.id) ?? null,
        durationMs: gone ? null : row.mediaDurationMs,
        sender,
        senderRole: !gone && row.senderId && hosts.has(row.senderId) ? 'host' : null,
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
        game: row.game && !gone ? toGameCard(row.game, people, playing.has(row.game.id)) : null,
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
