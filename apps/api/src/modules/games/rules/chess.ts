import { z } from 'zod';
import {
  drawn,
  type GameRules,
  IllegalMove,
  other,
  type Outcome,
  type Seat,
  won,
} from './rules.js';

/**
 * Chess. Squares are numbered 0 (a8) to 63 (h1), row by row as the board is drawn for White.
 * Pieces are letters as in FEN: capitals are White, `.` is empty.
 */
type Colour = 'w' | 'b';

export interface Position {
  board: string[];
  turn: Colour;
  /** Castling still possible: any of KQkq. */
  castling: string;
  /** The square a pawn just jumped over. */
  passant: number | null;
  /** Half moves since a capture or a pawn move. */
  quiet: number;
}
export interface Step {
  from: number;
  to: number;
  promotion?: 'q' | 'r' | 'b' | 'n';
}

const START = 'rnbqkbnrpppppppp................................PPPPPPPPRNBQKBNR';
const KNIGHT = [[1, 2], [2, 1], [2, -1], [1, -2], [-1, -2], [-2, -1], [-2, 1], [-1, 2]] as const; // prettier-ignore
const STRAIGHT = [[1, 0], [-1, 0], [0, 1], [0, -1]] as const; // prettier-ignore
const DIAGONAL = [[1, 1], [1, -1], [-1, 1], [-1, -1]] as const; // prettier-ignore
const ALL = [...STRAIGHT, ...DIAGONAL];

const colourOf = (piece: string): Colour | null =>
  piece === '.' ? null : piece === piece.toUpperCase() ? 'w' : 'b';
const flip = (colour: Colour): Colour => (colour === 'w' ? 'b' : 'w');
const at = (row: number, column: number): number =>
  row >= 0 && row < 8 && column >= 0 && column < 8 ? row * 8 + column : -1;

export const opening = (): Position => ({
  board: [...START],
  turn: 'w',
  castling: 'KQkq',
  passant: null,
  quiet: 0,
});

/** True when `by` attacks this square. */
export function attacked(board: string[], square: number, by: Colour): boolean {
  const row = square >> 3;
  const column = square & 7;
  const is = (cell: number, kinds: string) =>
    cell !== -1 && colourOf(board[cell]!) === by && kinds.includes(board[cell]!.toLowerCase());
  if (KNIGHT.some(([r, c]) => is(at(row + r, column + c), 'n'))) return true;
  if (ALL.some(([r, c]) => is(at(row + r, column + c), 'k'))) return true;
  // A white pawn attacks upwards, so it stands one row below what it attacks.
  const pawnRow = row + (by === 'w' ? 1 : -1);
  if (is(at(pawnRow, column - 1), 'p') || is(at(pawnRow, column + 1), 'p')) return true;
  const slides = (ways: readonly (readonly [number, number])[], kinds: string) =>
    ways.some(([r, c]) => {
      for (let n = 1; n < 8; n += 1) {
        const cell = at(row + r * n, column + c * n);
        if (cell === -1) return false;
        if (board[cell] !== '.') return is(cell, kinds);
      }
      return false;
    });
  return slides(STRAIGHT, 'rq') || slides(DIAGONAL, 'bq');
}

export const inCheck = (p: Position): boolean =>
  attacked(p.board, p.board.indexOf(p.turn === 'w' ? 'K' : 'k'), flip(p.turn));

/** Moves by how the pieces walk, before asking whether the own king is left in check. */
function walks({ board, turn, castling, passant }: Position): Step[] {
  const steps: Step[] = [];
  const add = (from: number, to: number) => steps.push({ from, to });
  board.forEach((piece, from) => {
    if (colourOf(piece) !== turn) return;
    const row = from >> 3;
    const column = from & 7;
    const kind = piece.toLowerCase();
    if (kind === 'p') {
      const up = turn === 'w' ? -1 : 1;
      const push = (to: number) => {
        if (to >> 3 === 0 || to >> 3 === 7)
          for (const promotion of ['q', 'r', 'b', 'n'] as const)
            steps.push({ from, to, promotion });
        else add(from, to);
      };
      const ahead = at(row + up, column);
      if (ahead !== -1 && board[ahead] === '.') {
        push(ahead);
        const jump = at(row + 2 * up, column);
        if (row === (turn === 'w' ? 6 : 1) && board[jump] === '.') add(from, jump);
      }
      for (const side of [-1, 1]) {
        const to = at(row + up, column + side);
        if (to !== -1 && (colourOf(board[to]!) === flip(turn) || to === passant)) push(to);
      }
      return;
    }
    const reach = kind === 'n' || kind === 'k' ? 1 : 7;
    const ways = kind === 'n' ? KNIGHT : kind === 'r' ? STRAIGHT : kind === 'b' ? DIAGONAL : ALL;
    for (const [r, c] of ways) {
      for (let n = 1; n <= reach; n += 1) {
        const to = at(row + r * n, column + c * n);
        if (to === -1 || colourOf(board[to]!) === turn) break;
        add(from, to);
        if (board[to] !== '.') break;
      }
    }
    if (kind !== 'k') return;
    const enemy = flip(turn);
    const [short, long] = turn === 'w' ? ['K', 'Q'] : ['k', 'q'];
    const free = (cells: number[]) => cells.every((cell) => board[cell] === '.');
    const safe = (cells: number[]) => cells.every((cell) => !attacked(board, cell, enemy));
    if (castling.includes(short!) && free([from + 1, from + 2]) && safe([from, from + 1, from + 2]))
      add(from, from + 2);
    if (
      castling.includes(long!) &&
      free([from - 1, from - 2, from - 3]) &&
      safe([from, from - 1, from - 2])
    )
      add(from, from - 2);
  });
  return steps;
}

/** The position after a move that is known to be possible. */
export function after(p: Position, { from, to, promotion }: Step): Position {
  const board = [...p.board];
  const piece = board[from]!;
  const pawn = piece.toLowerCase() === 'p';
  const taken = board[to] !== '.' || (pawn && to === p.passant);
  board[to] = promotion ? (p.turn === 'w' ? promotion.toUpperCase() : promotion) : piece;
  board[from] = '.';
  if (pawn && to === p.passant) board[to + (p.turn === 'w' ? 8 : -8)] = '.';
  if (piece.toLowerCase() === 'k' && Math.abs(to - from) === 2) {
    const [rookFrom, rookTo] = to > from ? [from + 3, from + 1] : [from - 4, from - 1];
    board[rookTo] = board[rookFrom]!;
    board[rookFrom] = '.';
  }
  // A king or rook that moved, or a rook that was taken, ends castling on that side.
  const lost: Record<number, string> = { 60: 'KQ', 63: 'K', 56: 'Q', 4: 'kq', 7: 'k', 0: 'q' };
  const gone = (lost[from] ?? '') + (lost[to] ?? '');
  return {
    board,
    turn: flip(p.turn),
    castling: [...p.castling].filter((c) => !gone.includes(c)).join(''),
    passant: pawn && Math.abs(to - from) === 16 ? (from + to) / 2 : null,
    quiet: pawn || taken ? 0 : p.quiet + 1,
  };
}

export function legalSteps(p: Position): Step[] {
  const king = p.turn === 'w' ? 'K' : 'k';
  return walks(p).filter((step) => {
    const { board } = after(p, step);
    return !attacked(board, board.indexOf(king), flip(p.turn));
  });
}

/** Neither side has enough left to give mate. */
export function tooFewPieces(board: string[]): boolean {
  const rest = board.flatMap((piece, cell) =>
    '.kK'.includes(piece) ? [] : [{ kind: piece.toLowerCase(), shade: ((cell >> 3) + cell) % 2 }],
  );
  if (rest.length === 0) return true;
  if (rest.length === 1) return 'bn'.includes(rest[0]!.kind);
  return rest.every((r) => r.kind === 'b' && r.shade === rest[0]!.shade);
}

// ── The game around the board ───────────────────────────────────────────────────────
export const CLOCKS = {
  blitz: { startMs: 5 * 60_000, bonusMs: 5000 },
  rapid: { startMs: 10 * 60_000, bonusMs: 0 },
} as const;

interface State extends Position {
  white: Seat;
  clock: keyof typeof CLOCKS;
  /** Thinking time left per seat, as of `since`. */
  left: [number, number];
  /** When the running clock started; null until both have made a first move. */
  since: number | null;
  moves: string[];
  /** How often each position has come up since the last capture or pawn move. */
  seen: Record<string, number>;
  drawOffer: Seat | null;
  ended: Outcome | null;
}

export const chessOptions = z.object({ clock: z.enum(['blitz', 'rapid']).default('rapid') });
export const chessMove = z.object({
  game: z.literal('CHESS'),
  from: z.number().int().min(0).max(63).optional(),
  to: z.number().int().min(0).max(63).optional(),
  promotion: z.enum(['q', 'r', 'b', 'n']).optional(),
  /** `offer` a draw, or answer the one on the table. */
  draw: z.enum(['offer', 'accept', 'decline']).optional(),
});
export const chessView = z.object({
  game: z.literal('CHESS'),
  /** 64 letters, a8 to h1; capitals are White, `.` is empty. */
  board: z.string(),
  white: z.number().int(),
  clock: z.enum(['blitz', 'rapid']),
  /** Milliseconds left per seat at the moment of this answer. */
  left: z.array(z.number().int()),
  running: z.boolean(),
  check: z.boolean(),
  last: z.object({ from: z.number().int(), to: z.number().int() }).nullable(),
  moves: z.array(z.string()),
  /** What I may play now. Empty when it is not my turn. */
  legal: z.array(z.object({ from: z.number().int(), to: z.number().int(), promotes: z.boolean() })),
  drawOffer: z.number().int().nullable(),
});

const name = (square: number) => 'abcdefgh'[square & 7]! + String(8 - (square >> 3));
const seatOf = (state: State): Seat => (state.turn === 'w' ? state.white : other(state.white));
const key = (p: Position) => `${p.board.join('')}${p.turn}${p.castling}${p.passant ?? ''}`;

function timeLeft(state: State, now: number): [number, number] {
  const left: [number, number] = [...state.left];
  if (state.since !== null && !state.ended)
    left[seatOf(state) as 0 | 1] -= Math.max(0, now - state.since);
  return left.map((ms) => Math.max(0, Math.round(ms))) as [number, number];
}

export const chess: GameRules<
  State,
  z.infer<typeof chessMove>,
  z.infer<typeof chessOptions>,
  z.infer<typeof chessView>
> = {
  seats: { min: 2, max: 2 },
  options: chessOptions,
  start: (_seats, { clock }, { random }) => {
    const p = opening();
    const time = CLOCKS[clock].startMs;
    return {
      ...p,
      white: random(2),
      clock,
      left: [time, time],
      since: null,
      moves: [],
      seen: { [key(p)]: 1 },
      drawOffer: null,
      ended: null,
    };
  },
  play(state, seat, { from, to, promotion, draw }, { now }) {
    if (draw === 'offer') {
      if (state.drawOffer !== null) throw new IllegalMove('illegal_move');
      state.drawOffer = seat;
      return;
    }
    if (draw) {
      if (state.drawOffer !== other(seat)) throw new IllegalMove('illegal_move');
      state.drawOffer = null;
      if (draw === 'accept') state.ended = drawn('agreed');
      return;
    }
    if (seat !== seatOf(state)) throw new IllegalMove('not_your_turn');
    const step = legalSteps(state).find(
      (s) => s.from === from && s.to === to && (s.promotion ?? null) === (promotion ?? null),
    );
    if (!step) throw new IllegalMove('illegal_move');

    if (state.since !== null) {
      state.left = timeLeft(state, now);
      state.left[seat as 0 | 1] += CLOCKS[state.clock].bonusMs;
    }
    const next = after(state, step);
    // Nothing can come back after a capture or a pawn move, so the memory starts again.
    if (next.quiet === 0) state.seen = {};
    Object.assign(state, next);
    state.moves.push(name(step.from) + name(step.to) + (step.promotion ?? ''));
    // Nobody loses on time to someone who has not sat down yet.
    state.since = state.moves.length >= 2 ? now : null;
    // Playing on is an answer to a draw offer.
    if (state.drawOffer === other(seat)) state.drawOffer = null;

    const repeats = (state.seen[key(state)] = (state.seen[key(state)] ?? 0) + 1);
    if (legalSteps(state).length === 0)
      state.ended = inCheck(state) ? won(seat, 'checkmate') : drawn('stalemate');
    else if (tooFewPieces(state.board)) state.ended = drawn('too_few_pieces');
    else if (repeats >= 3) state.ended = drawn('repetition');
    else if (state.quiet >= 100) state.ended = drawn('fifty_moves');
  },
  advance(state, now) {
    if (state.ended || state.since === null) return;
    const seat = seatOf(state);
    if (timeLeft(state, now)[seat as 0 | 1] > 0) return;
    state.left = timeLeft(state, now);
    state.since = null;
    // Time only loses to someone who still has something to win with.
    const rival = state.turn === 'w' ? 'b' : 'w';
    const bare = state.board.every((p) => colourOf(p) !== rival || p.toLowerCase() === 'k');
    state.ended = bare ? drawn('time') : won(other(seat), 'time');
  },
  nextAt: (state) =>
    state.ended || state.since === null ? null : state.since + state.left[seatOf(state) as 0 | 1],
  active: (state) => (state.ended ? [] : [seatOf(state)]),
  outcome: (state) => state.ended,
  view(state, seat, now) {
    const last = state.moves.at(-1);
    const square = (n: string) => (8 - Number(n[1])) * 8 + 'abcdefgh'.indexOf(n[0]!);
    const legal = !state.ended && seat === seatOf(state) ? legalSteps(state) : [];
    return {
      game: 'CHESS',
      board: state.board.join(''),
      white: state.white,
      clock: state.clock,
      left: timeLeft(state, now),
      running: state.since !== null && !state.ended,
      check: inCheck(state),
      last: last ? { from: square(last.slice(0, 2)), to: square(last.slice(2, 4)) } : null,
      moves: state.moves,
      legal: legal
        .filter((s) => !s.promotion || s.promotion === 'q')
        .map(({ from, to, promotion }) => ({ from, to, promotes: promotion !== undefined })),
      drawOffer: state.drawOffer,
    };
  },
};
