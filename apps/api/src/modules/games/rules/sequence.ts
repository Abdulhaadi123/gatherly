import { z } from 'zod';
import { drawn, type GameRules, IllegalMove, other, type Seat, shuffle, won } from './rules.js';

export const SIDE = 10;
const HAND = 7;
const ROW = 5;
const ROWS_TO_WIN = 2;
export const FREE = 'free';

const SUITS = ['S', 'H', 'D', 'C'];
const RANKS = ['2', '3', '4', '5', '6', '7', '8', '9', '10', 'Q', 'K', 'A'];
/** Jacks are not on the board: two of the suits go anywhere, the other two take a chip away. */
const WILD = ['JD', 'JC'];
const REMOVE = ['JS', 'JH'];
const PICTURED = SUITS.flatMap((suit) => RANKS.map((rank) => rank + suit));

/**
 * Our own board: from the outside in, along a spiral, every card once and then once more. The four
 * corners belong to everybody.
 */
export const LAYOUT: string[] = (() => {
  const cells = Array<string>(SIDE * SIDE).fill(FREE);
  const corner = (n: number) => [0, SIDE - 1, SIDE * (SIDE - 1), SIDE * SIDE - 1].includes(n);
  let [top, left, bottom, right] = [0, 0, SIDE - 1, SIDE - 1];
  const path: number[] = [];
  while (top <= bottom && left <= right) {
    for (let c = left; c <= right; c += 1) path.push(top * SIDE + c);
    for (let r = top + 1; r <= bottom; r += 1) path.push(r * SIDE + right);
    for (let c = right - 1; c >= left; c -= 1) path.push(bottom * SIDE + c);
    for (let r = bottom - 1; r > top; r -= 1) path.push(r * SIDE + left);
    top += 1;
    left += 1;
    bottom -= 1;
    right -= 1;
  }
  path
    .filter((cell) => !corner(cell))
    .forEach((cell, i) => (cells[cell] = PICTURED[i % PICTURED.length]!));
  return cells;
})();

interface State {
  deck: string[];
  discard: string[];
  hands: [string[], string[]];
  /** -1 empty, otherwise whose chip. */
  chips: number[];
  rows: { seat: Seat; cells: number[] }[];
  turn: Seat;
  /** A dead card may be exchanged once in a turn. */
  swapped: boolean;
  last: { seat: Seat; card: string; cell: number } | null;
}

export const sequenceMove = z.object({
  game: z.literal('SEQUENCE'),
  card: z.string().regex(/^(10|[2-9QKAJ])[SHDC]$/),
  /** Leave out to exchange a card whose two places are both taken. */
  cell: z
    .number()
    .int()
    .min(0)
    .max(SIDE * SIDE - 1)
    .optional(),
});
export const sequenceView = z.object({
  game: z.literal('SEQUENCE'),
  side: z.number().int(),
  /** The card on every square; "free" for the corners. */
  layout: z.array(z.string()),
  chips: z.array(z.number().int()),
  rows: z.array(z.object({ seat: z.number().int(), cells: z.array(z.number().int()) })),
  rowsToWin: z.number().int(),
  hand: z.array(
    z.object({
      card: z.string(),
      /** Where this card may be played now. Empty means it is dead and can be exchanged. */
      cells: z.array(z.number().int()),
    }),
  ),
  canSwap: z.boolean(),
  last: z.object({ seat: z.number().int(), card: z.string(), cell: z.number().int() }).nullable(),
});

const locked = (state: State, cell: number) => state.rows.some((r) => r.cells.includes(cell));

/** Every square this card may be played on by this seat. */
function places(state: State, seat: Seat, card: string): number[] {
  return state.chips.flatMap((chip, cell) => {
    if (LAYOUT[cell] === FREE) return [];
    if (REMOVE.includes(card)) return chip === other(seat) && !locked(state, cell) ? [cell] : [];
    return chip === -1 && (WILD.includes(card) || LAYOUT[cell] === card) ? [cell] : [];
  });
}

/** New rows of five through a chip just placed. Two rows may share one chip, not more. */
function findRows(state: State, seat: Seat, at: number): void {
  const owns = (cell: number) => LAYOUT[cell] === FREE || state.chips[cell] === seat;
  const taken = (cell: number) =>
    LAYOUT[cell] !== FREE && state.rows.some((r) => r.seat === seat && r.cells.includes(cell));
  const row = Math.floor(at / SIDE);
  const column = at % SIDE;
  for (const [dr, dc] of [
    [0, 1],
    [1, 0],
    [1, 1],
    [1, -1],
  ] as const) {
    for (let start = 1 - ROW; start <= 0; start += 1) {
      const cells = Array.from({ length: ROW }, (_, i) => {
        const r = row + (start + i) * dr;
        const c = column + (start + i) * dc;
        return r >= 0 && r < SIDE && c >= 0 && c < SIDE ? r * SIDE + c : -1;
      });
      if (cells.includes(-1) || !cells.every(owns)) continue;
      if (cells.filter(taken).length > 1) continue;
      state.rows.push({ seat, cells });
      break;
    }
  }
}

export const sequence: GameRules<
  State,
  z.infer<typeof sequenceMove>,
  object,
  z.infer<typeof sequenceView>
> = {
  seats: { min: 2, max: 2 },
  options: z.object({}),
  start(_seats, _options, { random }) {
    const pack = [...PICTURED, ...WILD, ...REMOVE];
    const deck = shuffle([...pack, ...pack], random);
    return {
      hands: [deck.splice(0, HAND), deck.splice(0, HAND)],
      deck,
      discard: [],
      chips: Array<number>(SIDE * SIDE).fill(-1),
      rows: [],
      turn: random(2),
      swapped: false,
      last: null,
    };
  },
  play(state, seat, { card, cell }, { random }) {
    if (seat !== state.turn) throw new IllegalMove('not_your_turn');
    const hand = state.hands[seat as 0 | 1];
    const held = hand.indexOf(card);
    if (held === -1) throw new IllegalMove('not_your_tile');
    const allowed = places(state, seat, card);
    if (cell === undefined) {
      if (allowed.length > 0 || state.swapped) throw new IllegalMove('illegal_move');
      state.swapped = true;
    } else {
      if (!allowed.includes(cell)) throw new IllegalMove('illegal_move');
      state.chips[cell] = REMOVE.includes(card) ? -1 : seat;
      state.last = { seat, card, cell };
      if (state.chips[cell] === seat) findRows(state, seat, cell);
      state.turn = other(seat);
      state.swapped = false;
    }
    hand.splice(held, 1);
    state.discard.push(card);
    if (state.deck.length === 0) {
      state.deck = shuffle(state.discard, random);
      state.discard = [];
    }
    hand.push(state.deck.shift()!);
  },
  active: (state) => [state.turn],
  outcome(state) {
    const scores = [0, 1].map((seat) => state.rows.filter((r) => r.seat === seat).length);
    const winner = scores.findIndex((rows) => rows >= ROWS_TO_WIN);
    if (winner !== -1) return won(winner, 'two_rows', scores);
    return state.chips.every((chip, cell) => chip !== -1 || LAYOUT[cell] === FREE)
      ? drawn('board_full', scores)
      : null;
  },
  view(state, seat) {
    const hand = state.hands[seat as 0 | 1] ?? [];
    return {
      game: 'SEQUENCE',
      side: SIDE,
      layout: LAYOUT,
      chips: state.chips,
      rows: state.rows,
      rowsToWin: ROWS_TO_WIN,
      hand: hand.map((card) => ({ card, cells: places(state, seat, card) })),
      canSwap: state.turn === seat && !state.swapped,
      last: state.last,
    };
  },
};
