import { randomInt } from 'node:crypto';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Env } from '../../config/env.schema.js';
import type { GameType, Prisma } from '../../generated/prisma/client.js';
import { PrismaService } from '../../infrastructure/prisma/prisma.service.js';
import { ChatAccessService } from '../chat/chat-access.service.js';
import { PresenceService } from '../../infrastructure/realtime/presence.service.js';
import { type LiveEvent, RealtimeBus } from '../../infrastructure/realtime/realtime.bus.js';
import { MessagesService } from '../chat/messages.service.js';
import { UserSummaryService } from '../directory/user-summary.service.js';
import { BlocksService } from '../friends/blocks.service.js';
import { paidUp } from '../meet/meet-plus.service.js';
import { PushService } from '../push/push.service.js';
import { gameName, pushText } from '../push/push.templates.js';
import type { ChallengeInput, GameResponse } from './games.schemas.js';
import { LeaderboardsService } from './leaderboards.service.js';
import { GROUP_GAMES, isGroupGame } from './rules/kinds.js';
import { type GameMove, RULES } from './rules/registry.js';
import { IllegalMove, type Moment, type Outcome, type Seat } from './rules/rules.js';

/** What the state column holds: the board itself, and what every game needs around it. */
interface Saved {
  board: unknown;
  /** Moves per seat. A game somebody never took part in does not count for the leaderboards. */
  moves: number[];
  outcome: Outcome | null;
}

const gameSelect = {
  id: true,
  conversationId: true,
  messageId: true,
  type: true,
  status: true,
  createdById: true,
  options: true,
  state: true,
  turnUserId: true,
  version: true,
  players: {
    select: { userId: true, seat: true, result: true, score: true },
    orderBy: { seat: 'asc' },
  },
} satisfies Prisma.GameSessionSelect;
type GameRow = Prisma.GameSessionGetPayload<{ select: typeof gameSelect }>;
type Tx = Prisma.TransactionClient;

/** A question answered by a whole group at once queues up for the same row. */
const LOCK = { timeout: 10_000 };

/** Someone seen this recently has the app open, and needs no notification for a move. */
const HERE_MS = 90_000;

const HOUR_MS = 3_600_000;
const DAY_MS = 24 * HOUR_MS;
/** Games that can end by themselves. */
const TIMED: GameType[] = ['CHESS', 'DRAW_AND_GUESS', ...GROUP_GAMES];

const notFound = () =>
  new NotFoundException({ code: 'game_not_found', message: 'This game is no longer here.' });
const refuse = (code: string, message: string) => new ConflictException({ code, message });

const moment = (): Moment => ({ now: Date.now(), random: (below) => randomInt(below) });
const savedOf = (game: GameRow) => game.state as unknown as Saved;
const seatOf = (game: GameRow, userId: string): Seat | null =>
  game.players.find((p) => p.userId === userId)?.seat ?? null;

/**
 * Challenges and the games that come out of them. The rules decide everything and run only here;
 * a phone sends what its player wants to do and gets back what that player may see.
 *
 * Every change locks its own row (`SELECT … FOR UPDATE`), so two people who tap at the same moment
 * are served one after the other, on any number of servers.
 */
@Injectable()
export class GamesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: ChatAccessService,
    private readonly messages: MessagesService,
    private readonly summaries: UserSummaryService,
    private readonly blocks: BlocksService,
    private readonly boards: LeaderboardsService,
    private readonly bus: RealtimeBus,
    private readonly presence: PresenceService,
    private readonly push: PushService,
    private readonly config: ConfigService<Env, true>,
  ) {}

  // ── Before the game ─────────────────────────────────────────────────────────────

  async challenge(userId: string, conversationId: string, { type, clock }: ChallengeInput) {
    const room = await this.access.room(userId, conversationId);
    if (room.closedReason)
      throw new ForbiddenException({
        code: 'cannot_send',
        message: 'You cannot play in this chat.',
        details: { reason: room.closedReason },
      });
    if (room.type === 'DIRECT' && isGroupGame(type))
      throw new BadRequestException({
        code: 'game_needs_group',
        message: 'This game needs a group.',
      });
    // One open challenge of a kind is enough; a second tap must not fill the chat.
    const waiting = await this.prisma.gameSession.count({
      where: {
        conversationId,
        type,
        status: 'CHALLENGE_OPEN',
        ...(isGroupGame(type) ? {} : { createdById: userId }),
      },
    });
    if (waiting > 0) throw refuse('game_already_open', 'This challenge is already waiting.');
    if (room.type !== 'DIRECT') await this.refuseBeyondLimit(userId);
    const options = RULES[type].options.parse({ clock }) as Prisma.InputJsonValue;
    return this.messages.postGame(userId, room, { type, options });
  }

  /** Where "Games" on a chat leads: a game going on, or a challenge I may still accept. */
  async current(userId: string, conversationId: string): Promise<{ gameId: string | null }> {
    await this.access.room(userId, conversationId);
    const game = await this.prisma.gameSession.findFirst({
      where: {
        conversationId,
        message: { sender: this.blocks.visibleTo(userId) },
        OR: [{ status: 'CHALLENGE_OPEN' }, { status: 'ACTIVE', players: { some: { userId } } }],
      },
      orderBy: { id: 'desc' },
      select: { id: true },
    });
    return { gameId: game?.id ?? null };
  }

  /** Accepts a challenge ("first to accept plays"), or sits down in the lobby of a group game. */
  async join(userId: string, gameId: string): Promise<GameResponse> {
    await this.mayJoin(userId, gameId);
    const game = await this.locked(gameId, async (tx, row) => {
      if (seatOf(row, userId) !== null) return row;
      const rules = RULES[row.type];
      if (row.status !== 'CHALLENGE_OPEN' || row.players.length >= rules.seats.max)
        throw refuse('game_taken', 'Somebody else was faster.');
      const seat = Math.max(...row.players.map((p) => p.seat)) + 1;
      await tx.gamePlayer.create({ data: { sessionId: gameId, userId, seat } });
      if (isGroupGame(row.type)) await this.touch(tx, gameId);
      else await this.begin(tx, await this.read(tx, gameId));
      return this.read(tx, gameId);
    });
    this.tell(game, true);
    if (game.status === 'ACTIVE') this.remind(game, game.createdById, 'game_accepted', userId);
    return this.present(userId, game);
  }

  /** Starts a group game with whoever has joined. */
  async start(userId: string, gameId: string): Promise<GameResponse> {
    const game = await this.locked(gameId, async (tx, row) => {
      if (row.createdById !== userId || !isGroupGame(row.type))
        throw new ForbiddenException({
          code: 'not_game_host',
          message: 'Only the person who opened the game can start it.',
        });
      if (row.status !== 'CHALLENGE_OPEN') throw refuse('game_over', 'This game has begun.');
      if (row.players.length < RULES[row.type].seats.min)
        throw refuse('game_needs_players', 'Wait for more people.');
      // Somebody may have left the lobby again: seats are counted without gaps.
      for (const [seat, p] of row.players.entries())
        if (p.seat !== seat)
          await tx.gamePlayer.update({
            where: { sessionId_userId: { sessionId: gameId, userId: p.userId } },
            data: { seat },
          });
      await this.begin(tx, await this.read(tx, gameId));
      return this.read(tx, gameId);
    });
    await this.messages.system(game.conversationId, userId, `game_started_${game.type}`);
    this.tell(game, true);
    return this.present(userId, game);
  }

  /** Takes a challenge back, says no to one, or leaves a lobby. */
  async cancel(userId: string, gameId: string): Promise<void> {
    const { conversationId } = await this.find(gameId);
    const room = await this.access.room(userId, conversationId);
    const game = await this.locked(gameId, async (tx, row) => {
      if (row.status !== 'CHALLENGE_OPEN') throw refuse('game_over', 'This game has begun.');
      const mine = row.createdById === userId || room.type === 'DIRECT' || room.isAdmin;
      if (mine)
        await tx.gameSession.update({
          where: { id: gameId },
          data: { status: 'CANCELLED', endedAt: new Date(), version: { increment: 1 } },
        });
      else if (seatOf(row, userId) !== null) {
        await tx.gamePlayer.delete({
          where: { sessionId_userId: { sessionId: gameId, userId } },
        });
        await this.touch(tx, gameId);
      } else throw notFound();
      return this.read(tx, gameId);
    });
    this.tell(game, true);
  }

  // ── During the game ─────────────────────────────────────────────────────────────

  async view(userId: string, gameId: string): Promise<GameResponse> {
    const game = await this.find(gameId);
    await this.mayLook(userId, game);
    if (game.status !== 'ACTIVE') return this.present(userId, game);
    // Time may have ended it while nobody was looking.
    if (!this.passTime(game)) return this.present(userId, game);
    const ended = await this.locked(gameId, (tx, row) => this.settle(tx, row));
    this.tell(ended, true);
    return this.present(userId, ended);
  }

  async play(userId: string, gameId: string, move: GameMove): Promise<GameResponse> {
    await this.mayLook(userId, await this.find(gameId));
    let before: string | null = null;
    let quiet = false;
    const game = await this.locked(gameId, async (tx, row) => {
      const seat = seatOf(row, userId);
      if (seat === null) throw notFound();
      if (row.status !== 'ACTIVE') throw refuse('game_over', 'This game is over.');
      if (move.game !== row.type)
        throw new BadRequestException({ code: 'game_illegal_move', message: 'Another game.' });
      before = row.turnUserId;
      if (this.passTime(row)) return this.settle(tx, row);
      const saved = savedOf(row);
      const due = RULES[row.type].nextAt?.(saved.board);
      try {
        RULES[row.type].play(saved.board, seat, move, moment());
      } catch (error) {
        if (!(error instanceof IllegalMove)) throw error;
        throw refuse(`game_${error.code}`, 'The rules do not allow that.');
      }
      saved.moves[seat] = (saved.moves[seat] ?? 0) + 1;
      quiet = isGroupGame(row.type) && RULES[row.type].nextAt?.(saved.board) === due;
      return this.settle(tx, row);
    });
    // One of fifty answers changes nothing for the others until the question closes.
    if (!quiet) this.tell(game, game.status !== 'ACTIVE' || before !== game.turnUserId);
    if (game.turnUserId && game.turnUserId !== before && game.turnUserId !== userId)
      this.remind(game, game.turnUserId, 'game_your_turn');
    return this.present(userId, game);
  }

  /** Gives up a duel. */
  async resign(userId: string, gameId: string): Promise<GameResponse> {
    const game = await this.locked(gameId, async (tx, row) => {
      const seat = seatOf(row, userId);
      if (seat === null) throw notFound();
      if (row.status !== 'ACTIVE' || isGroupGame(row.type))
        throw refuse('game_over', 'This game cannot be given up.');
      const scores = row.players.map(() => 0);
      savedOf(row).outcome ??= { winners: [1 - seat], scores, reason: 'resigned' };
      return this.settle(tx, row);
    });
    this.tell(game, true);
    return this.present(userId, game);
  }

  // ── Housekeeping ────────────────────────────────────────────────────────────────

  /**
   * Ends what nobody came back to: games whose clock ran out unseen get their real result, and
   * challenges and boards left alone for a long time are called off. Old boards are emptied, the
   * result stays.
   */
  async tidy(now = new Date()): Promise<number> {
    const before = (ms: number) => ({ lt: new Date(now.getTime() - ms) });
    const timed = await this.prisma.gameSession.findMany({
      where: { status: 'ACTIVE', type: { in: TIMED }, updatedAt: before(HOUR_MS) },
      select: { id: true },
      orderBy: { updatedAt: 'asc' },
      take: 500,
    });
    let ended = 0;
    for (const { id } of timed) {
      const game = await this.locked(id, async (tx, row) =>
        row.status === 'ACTIVE' && this.passTime(row) ? this.settle(tx, row) : row,
      );
      if (game.status === 'FINISHED') ended += 1;
    }
    const left = await this.prisma.gameSession.updateMany({
      where: {
        OR: [
          { status: 'ACTIVE', updatedAt: before(7 * DAY_MS) },
          { status: 'CHALLENGE_OPEN', updatedAt: before(30 * DAY_MS) },
          { status: 'CHALLENGE_OPEN', type: { in: [...GROUP_GAMES] }, updatedAt: before(DAY_MS) },
        ],
      },
      data: {
        status: 'CANCELLED',
        endedAt: now,
        turnUserId: null,
        version: { increment: 1 },
      },
    });
    await this.prisma.$executeRaw`
      UPDATE "game_sessions" SET "state" = NULL WHERE "id" IN (
        SELECT "id" FROM "game_sessions"
        WHERE "status" IN ('FINISHED', 'CANCELLED') AND "state" IS NOT NULL
          AND "updatedAt" < ${new Date(now.getTime() - 30 * DAY_MS)}
        LIMIT 5000)`;
    return ended + left.count;
  }

  // ── Internals ───────────────────────────────────────────────────────────────────

  private async find(gameId: string): Promise<GameRow> {
    const game = await this.prisma.gameSession.findUnique({
      where: { id: gameId },
      select: gameSelect,
    });
    if (!game) throw notFound();
    return game;
  }

  private read = (tx: Tx, gameId: string): Promise<GameRow> =>
    tx.gameSession.findUniqueOrThrow({ where: { id: gameId }, select: gameSelect });

  /** The people at the table changed, the game itself did not. */
  private touch = (tx: Tx, gameId: string) =>
    tx.gameSession.update({
      where: { id: gameId },
      data: { version: { increment: 1 } },
      select: { id: true },
    });

  /** Runs one change with the game's row to itself. */
  private locked(gameId: string, change: (tx: Tx, row: GameRow) => Promise<GameRow>) {
    return this.prisma.$transaction(async (tx) => {
      const found = await tx.$queryRaw<unknown[]>`
        SELECT 1 FROM "game_sessions" WHERE "id" = ${gameId}::uuid FOR UPDATE`;
      if (found.length === 0) throw notFound();
      return change(tx, await this.read(tx, gameId));
    }, LOCK);
  }

  /**
   * A seat gives the right to the game, even after leaving the circle it began in, so that nobody
   * is left alone at the board. Everybody else needs to be in the chat. A block ends the sight of
   * each other in a duel as everywhere else.
   */
  private async mayLook(userId: string, game: GameRow): Promise<void> {
    if (seatOf(game, userId) === null) {
      await this.access.room(userId, game.conversationId);
      return;
    }
    if (isGroupGame(game.type)) return;
    const rival = game.players.find((p) => p.userId !== userId);
    if (rival && (await this.blocks.isBlockedEitherWay(userId, rival.userId))) throw notFound();
  }

  /** A group is full of phones: only Premium may challenge there without end. */
  private async refuseBeyondLimit(userId: string): Promise<void> {
    const limit = this.config.get('GAMES_FREE_CHALLENGES_PER_DAY', { infer: true });
    const sent = await this.prisma.gameSession.count({
      where: {
        createdById: userId,
        createdAt: { gt: new Date(Date.now() - DAY_MS) },
        conversation: { type: { not: 'DIRECT' } },
      },
    });
    if (sent < limit) return;
    const premium = await this.prisma.subscription.count({
      where: { userId, plan: 'PREMIUM', ...paidUp() },
    });
    if (premium === 0)
      throw new ForbiddenException({
        code: 'challenges_used_up',
        message: 'No challenges left in group chats for now.',
      });
  }

  private async mayJoin(userId: string, gameId: string): Promise<void> {
    const game = await this.find(gameId);
    const room = await this.access.room(userId, game.conversationId);
    if (room.closedReason)
      throw new ForbiddenException({
        code: 'cannot_send',
        message: 'You cannot play in this chat.',
        details: { reason: room.closedReason },
      });
    if (await this.blocks.isBlockedEitherWay(userId, game.createdById)) throw notFound();
  }

  private async begin(tx: Tx, row: GameRow): Promise<void> {
    const rules = RULES[row.type];
    const board = rules.start(row.players.length, row.options ?? {}, moment());
    row.state = { board, moves: row.players.map(() => 0), outcome: null } as never;
    await tx.gameSession.update({
      where: { id: row.id },
      data: { status: 'ACTIVE', startedAt: new Date(), ...this.columns(row) },
      select: { id: true },
    });
  }

  /** Brings the board up to now. True when that ended the game. */
  private passTime(row: GameRow): boolean {
    const saved = savedOf(row);
    const rules = RULES[row.type];
    rules.advance?.(saved.board, Date.now());
    saved.outcome ??= rules.outcome(saved.board);
    return saved.outcome !== null;
  }

  private columns(row: GameRow) {
    const saved = savedOf(row);
    const active = saved.outcome ? [] : RULES[row.type].active(saved.board);
    const turn = !isGroupGame(row.type) && active.length === 1 ? active[0] : undefined;
    return {
      state: saved as unknown as Prisma.InputJsonValue,
      turnUserId: row.players.find((p) => p.seat === turn)?.userId ?? null,
      version: { increment: 1 },
    };
  }

  /** Brings the board up to now, writes it and, when the game has ended, the result and what it adds to the statistics. */
  private async settle(tx: Tx, row: GameRow): Promise<GameRow> {
    if (row.status !== 'ACTIVE') return row;
    this.passTime(row);
    const { outcome, moves } = savedOf(row);
    await tx.gameSession.update({
      where: { id: row.id },
      data: {
        ...this.columns(row),
        ...(outcome ? { status: 'FINISHED' as const, endedAt: new Date() } : {}),
      },
      select: { id: true },
    });
    if (outcome) {
      const results = row.players.map((p) => ({
        userId: p.userId,
        score: outcome.scores[p.seat] ?? 0,
        result:
          outcome.winners.length === 0
            ? ('DRAW' as const)
            : outcome.winners.includes(p.seat)
              ? ('WIN' as const)
              : ('LOSS' as const),
      }));
      await this.boards.record(tx, row.id, row.type, results, moves);
    }
    return this.read(tx, row.id);
  }

  /** Signals the players, and everybody in the chat when the card looks different now. */
  private tell(game: GameRow, cardChanged: boolean): void {
    const event: LiveEvent = {
      type: 'game',
      conversationId: game.conversationId,
      gameId: game.id,
      version: game.version,
    };
    this.bus.publish({ userIds: game.players.map((p) => p.userId), event });
    if (cardChanged && game.messageId) this.messages.changed(game.messageId);
  }

  /** A notification for someone who has put the phone away, never for someone at the board. */
  private remind(game: GameRow, userId: string, text: string, byId?: string): void {
    void (async () => {
      if ((await this.presence.hereWithin(HERE_MS, [userId])).size > 0) return;
      const by = byId
        ? await this.prisma.user.findUnique({ where: { id: byId }, select: { displayName: true } })
        : null;
      this.push.send({
        userIds: [userId],
        category: 'games',
        content: (language) => {
          const name = gameName(game.type, language);
          return { title: name, body: pushText(text, { name, person: by?.displayName }, language) };
        },
        data: { route: `/games/${game.id}` },
      });
    })().catch(() => undefined);
  }

  private async present(userId: string, game: GameRow): Promise<GameResponse> {
    const people = await this.summaries.summaries(game.players.map((p) => p.userId));
    const rules = RULES[game.type];
    const mySeat = seatOf(game, userId);
    const now = Date.now();
    const saved = game.state ? savedOf(game) : null;
    if (saved && !saved.outcome) rules.advance?.(saved.board, now);
    const next = saved && !saved.outcome ? (rules.nextAt?.(saved.board) ?? null) : null;
    const { clock } = (game.options ?? {}) as { clock?: string };
    return {
      id: game.id,
      conversationId: game.conversationId,
      version: game.version,
      type: game.type,
      status: game.status,
      createdById: game.createdById,
      clock: clock ?? null,
      players: game.players.map(({ seat, userId: id, result, score }) => ({
        seat,
        // A player who deleted the account keeps the seat, without a name.
        user: people.get(id) ?? {
          id,
          displayName: '',
          photoUrl: null,
          city: null,
          ageRange: null,
          isPhotoVerified: false,
          isNew: false,
        },
        result,
        score,
      })),
      mySeat,
      active: saved && !saved.outcome ? rules.active(saved.board) : [],
      view: saved && mySeat !== null ? rules.view(saved.board, mySeat, now) : null,
      outcome: saved?.outcome ?? null,
      changesIn: next === null ? null : Math.max(0, Math.round(next - now)),
      minPlayers: rules.seats.min,
      maxPlayers: rules.seats.max,
    };
  }
}
