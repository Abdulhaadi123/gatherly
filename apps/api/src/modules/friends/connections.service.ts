import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  HttpException,
  HttpStatus,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { type CursorQuery, cursorArgs, toPage } from '../../common/pagination/pagination.js';
import { isUniqueViolation } from '../../common/prisma/errors.js';
import type { Connection, Prisma } from '../../generated/prisma/client.js';
import { PrismaService } from '../../infrastructure/prisma/prisma.service.js';
import { UserSummaryService } from '../directory/user-summary.service.js';
import { NotificationsService } from '../notifications/notifications.service.js';
import { BlocksService } from './blocks.service.js';
import type { Relationship } from './friends.schemas.js';

const MAX_PENDING_SENT = 200;
const DECLINE_COOLDOWN_MS = 30 * 86_400_000;

type PairRow = Pick<Connection, 'id' | 'requesterId' | 'addresseeId' | 'status' | 'respondedAt'>;

@Injectable()
export class ConnectionsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly summaries: UserSummaryService,
    private readonly blocks: BlocksService,
    private readonly notifications: NotificationsService,
  ) {}

  /** Which of `ids` are accepted connections of `me`. One query, however many ids. */
  async friendsAmong(me: string, ids: string[]): Promise<string[]> {
    if (ids.length === 0) return [];
    const rows = await this.prisma.connection.findMany({
      where: {
        status: 'ACCEPTED',
        OR: [
          { requesterId: me, addresseeId: { in: ids } },
          { addresseeId: me, requesterId: { in: ids } },
        ],
      },
      select: { requesterId: true, addresseeId: true },
    });
    return rows.map((c) => (c.requesterId === me ? c.addresseeId : c.requesterId));
  }

  /**
   * A filter for queries over people (or over things with an author): accepted connections of `me`.
   * Other modules use this instead of reading the connections table.
   */
  friendOf(me: string): Prisma.UserWhereInput {
    return {
      OR: [
        { connectionsSent: { some: { addresseeId: me, status: 'ACCEPTED' } } },
        { connectionsReceived: { some: { requesterId: me, status: 'ACCEPTED' } } },
      ],
    };
  }

  /** The user ids of up to `max` accepted connections of `me`. */
  async friendIds(me: string, max: number): Promise<string[]> {
    const rows = await this.prisma.connection.findMany({
      where: { status: 'ACCEPTED', OR: [{ requesterId: me }, { addresseeId: me }] },
      select: { requesterId: true, addresseeId: true },
      take: max,
    });
    return rows.map((c) => (c.requesterId === me ? c.addresseeId : c.requesterId));
  }

  /** The user ids of my accepted connections, a page at a time. */
  async friendIdsPage(me: string, query: CursorQuery) {
    const rows = await this.prisma.connection.findMany({
      where: { status: 'ACCEPTED', OR: [{ requesterId: me }, { addresseeId: me }] },
      select: { id: true, requesterId: true, addresseeId: true },
      ...cursorArgs(query),
    });
    return toPage(rows, query.limit, (c) => (c.requesterId === me ? c.addresseeId : c.requesterId));
  }

  /** How `me` relates to `other`, for profile screens ("Connect", "Request sent", "Friends"). */
  async relationship(me: string, other: string): Promise<Relationship> {
    const row = await this.findPair(me, other);
    if (!row || row.status === 'DECLINED') return { state: 'none', connectionId: null };
    if (row.status === 'ACCEPTED') return { state: 'connected', connectionId: row.id };
    return {
      state: row.requesterId === me ? 'request_sent' : 'request_received',
      connectionId: row.id,
    };
  }

  async request(me: string, targetId: string) {
    if (me === targetId)
      throw new BadRequestException({
        code: 'cannot_connect_self',
        message: 'You cannot add yourself.',
      });

    const target = await this.prisma.user.findFirst({
      where: { id: targetId, status: 'ACTIVE' },
      select: { id: true },
    });
    // Blocked and missing look identical, so blocking cannot be used to probe who exists.
    if (!target || (await this.blocks.isBlockedEitherWay(me, targetId))) {
      throw new NotFoundException({ code: 'user_not_found', message: 'User not found.' });
    }

    const existing = await this.findPair(me, targetId);
    if (existing) return this.resolveExisting(me, existing);

    if (
      (await this.prisma.connection.count({ where: { requesterId: me, status: 'PENDING' } })) >=
      MAX_PENDING_SENT
    ) {
      throw new HttpException(
        { code: 'too_many_requests', message: 'Too many pending requests.' },
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    try {
      const created = await this.prisma.connection.create({
        data: { requesterId: me, addresseeId: targetId },
      });
      await this.notifications.notifySafely(targetId, {
        type: 'connection_request',
        data: { route: '/connections/requests', fromUserId: me },
      });
      return { id: created.id, status: created.status };
    } catch (error) {
      // Two people tapped "Connect" at the same moment: the pair index let one row in.
      if (isUniqueViolation(error)) {
        const raced = await this.findPair(me, targetId);
        if (raced) return this.resolveExisting(me, raced);
      }
      throw error;
    }
  }

  async respond(me: string, connectionId: string, action: 'accept' | 'decline') {
    const row = await this.prisma.connection.findUnique({ where: { id: connectionId } });
    if (!row || row.addresseeId !== me)
      throw new NotFoundException({ code: 'request_not_found', message: 'Request not found.' });
    if (row.status !== 'PENDING')
      throw new ConflictException({
        code: 'already_answered',
        message: 'This request was already answered.',
      });

    const status = action === 'accept' ? 'ACCEPTED' : 'DECLINED';
    // Only one of two simultaneous answers can change a still-pending row.
    const updated = await this.prisma.connection.updateMany({
      where: { id: connectionId, status: 'PENDING' },
      data: { status, respondedAt: new Date() },
    });
    if (updated.count === 0)
      throw new ConflictException({
        code: 'already_answered',
        message: 'This request was already answered.',
      });

    if (action === 'accept') {
      await this.notifications.notifySafely(row.requesterId, {
        type: 'connection_accepted',
        data: { route: `/users/${me}`, userId: me },
      });
    }
    return { id: connectionId, status };
  }

  /** Both people said yes elsewhere (a Meet match): connected, whatever stood between them before. */
  async connect(tx: Prisma.TransactionClient, a: string, b: string): Promise<void> {
    const connected = { status: 'ACCEPTED' as const, respondedAt: new Date() };
    const updated = await tx.connection.updateMany({
      where: {
        OR: [
          { requesterId: a, addresseeId: b },
          { requesterId: b, addresseeId: a },
        ],
      },
      data: connected,
    });
    if (updated.count === 0)
      await tx.connection.create({ data: { requesterId: a, addresseeId: b, ...connected } });
  }

  /** Disconnect, cancel a request I sent, or dismiss one I received. */
  async remove(me: string, connectionId: string): Promise<void> {
    const result = await this.prisma.connection.deleteMany({
      where: { id: connectionId, OR: [{ requesterId: me }, { addresseeId: me }] },
    });
    if (result.count === 0)
      throw new NotFoundException({
        code: 'connection_not_found',
        message: 'Connection not found.',
      });
  }

  listFriends(me: string, query: CursorQuery) {
    return this.page(me, query, {
      status: 'ACCEPTED',
      OR: [{ requesterId: me }, { addresseeId: me }],
    });
  }

  listIncoming(me: string, query: CursorQuery) {
    return this.page(me, query, { status: 'PENDING', addresseeId: me });
  }

  listSent(me: string, query: CursorQuery) {
    return this.page(me, query, { status: 'PENDING', requesterId: me });
  }

  // ── Internals ──────────────────────────────────────────────────────────────────

  private async page(me: string, query: CursorQuery, where: Prisma.ConnectionWhereInput) {
    const rows = await this.prisma.connection.findMany({ where, ...cursorArgs(query) });
    const page = toPage(rows, query.limit);
    // One query for every person on the page, not one per row.
    const people = await this.summaries.summaries(
      page.items.map((r) => (r.requesterId === me ? r.addresseeId : r.requesterId)),
    );
    return {
      items: page.items.flatMap((r) => {
        const user = people.get(r.requesterId === me ? r.addresseeId : r.requesterId);
        return user
          ? [{ id: r.id, status: r.status, user, createdAt: r.createdAt.toISOString() }]
          : [];
      }),
      nextCursor: page.nextCursor,
    };
  }

  private findPair(a: string, b: string): Promise<PairRow | null> {
    return this.prisma.connection.findFirst({
      where: {
        OR: [
          { requesterId: a, addresseeId: b },
          { requesterId: b, addresseeId: a },
        ],
      },
      select: { id: true, requesterId: true, addresseeId: true, status: true, respondedAt: true },
    });
  }

  /** There is already a row for this pair: decide what "Connect" means now. */
  private async resolveExisting(me: string, row: PairRow) {
    if (row.status === 'ACCEPTED') {
      throw new ConflictException({
        code: 'already_connected',
        message: 'You are already connected.',
      });
    }
    if (row.status === 'PENDING') {
      if (row.requesterId === me)
        throw new ConflictException({ code: 'request_exists', message: 'Request already sent.' });
      // They already asked me: connecting back means yes.
      return this.respond(me, row.id, 'accept');
    }
    // DECLINED: nobody can keep asking, but after a cooldown a fresh request is allowed.
    const declinedAt = row.respondedAt?.getTime() ?? 0;
    if (Date.now() - declinedAt < DECLINE_COOLDOWN_MS) {
      throw new ForbiddenException({
        code: 'request_declined',
        message: 'This request was declined recently.',
      });
    }
    const other = row.requesterId === me ? row.addresseeId : row.requesterId;
    const renewed = await this.prisma.connection.update({
      where: { id: row.id },
      data: { requesterId: me, addresseeId: other, status: 'PENDING', respondedAt: null },
    });
    await this.notifications.notifySafely(other, {
      type: 'connection_request',
      data: { route: '/connections/requests', fromUserId: me },
    });
    return { id: renewed.id, status: renewed.status };
  }
}
