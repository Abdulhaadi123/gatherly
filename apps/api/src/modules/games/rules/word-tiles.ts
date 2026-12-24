import { z } from 'zod';
import { byScore, type GameRules, IllegalMove, other, type Seat, shuffle } from './rules.js';
import { isWord } from './words.js';

export const SIZE = 11;
const CENTRE = (SIZE * SIZE - 1) / 2;
const RACK = 7;
/** For using every tile of the rack in one turn. */
const ALL_TILES_BONUS = 35;
/** Turns in a row without a word before the game is called off. */
const MAX_IDLE = 4;
export const BLANK = '_';

/** How many of each letter are in the bag, and what each is worth. */
const LETTERS: Record<string, [count: number, value: number]> = {
  A: [6, 1], B: [1, 3], C: [2, 3], D: [3, 2], E: [8, 1], F: [1, 4], G: [2, 2], H: [2, 4], I: [6, 1],
  J: [1, 8], K: [1, 5], L: [3, 1], M: [2, 3], N: [4, 1], O: [5, 1], P: [2, 3], Q: [1, 10], R: [4, 1],
  S: [4, 1], T: [4, 1], U: [3, 1], V: [1, 4], W: [1, 4], X: [1, 8], Y: [1, 4], Z: [1, 10],
  [BLANK]: [2, 0],
}; // prettier-ignore
export const valueOf = (letter: string): number => LETTERS[letter]?.[1] ?? 0;

/** One quarter of the board; the rest is its mirror image. t/d = letter x3/x2, T/D = word x3/x2. */
const CORNER = ['T..d.t', '.D...d', '..D.d.', 'd..t..', '..d.D.', 'td...D'];
/** The premium squares row by row; `.` is a plain one. */
export const PREMIUM: string = Array.from({ length: SIZE * SIZE }, (_, at) => {
  const fold = (n: number) => Math.min(n, SIZE - 1 - n);
  return CORNER[fold(Math.floor(at / SIZE))]![fold(at % SIZE)]!;
}).join('');

interface Tile {
  letter: string;
  /** A blank stands for this letter and is worth nothing. */
  blank: boolean;
}

interface State {
  cells: (Tile | null)[];
  bag: string[];
  racks: [string[], string[]];
  scores: [number, number];
  turn: Seat;
  idle: number;
  last: { seat: Seat; kind: 'word' | 'swap' | 'pass'; words: string[]; points: number; cells: number[] } | null; // prettier-ignore
}

export const wordTilesMove = z.object({
  game: z.literal('SCRABBLE'),
  /** Tiles laid on the board. A blank says which letter it stands for. */
  place: z
    .array(
      z.object({
        cell: z
          .number()
          .int()
          .min(0)
          .max(SIZE * SIZE - 1),
        letter: z.string().regex(/^[A-Z]$/),
        blank: z.boolean().default(false),
      }),
    )
    .min(1)
    .max(RACK)
    .optional(),
  /** Letters put back in exchange for new ones. */
  swap: z
    .array(z.string().regex(/^[A-Z_]$/))
    .min(1)
    .max(RACK)
    .optional(),
  pass: z.literal(true).optional(),
});
export const wordTilesView = z.object({
  game: z.literal('SCRABBLE'),
  size: z.number().int(),
  premium: z.string(),
  cells: z.array(
    z.object({ letter: z.string(), blank: z.boolean(), value: z.number() }).nullable(),
  ),
  rack: z.array(z.object({ letter: z.string(), value: z.number().int() })),
  left: z.number().int(),
  scores: z.array(z.number().int()),
  last: z
    .object({
      seat: z.number().int(),
      kind: z.enum(['word', 'swap', 'pass']),
      words: z.array(z.string()),
      points: z.number().int(),
      cells: z.array(z.number().int()),
    })
    .nullable(),
});
type Move = z.infer<typeof wordTilesMove>;

/** Takes these letters out of a rack; throws when one is not there. */
function without(rack: string[], letters: string[]): string[] {
  const left = [...rack];
  for (const letter of letters) {
    const at = left.indexOf(letter);
    if (at === -1) throw new IllegalMove('not_your_tile');
    left.splice(at, 1);
  }
  return left;
}

/** The whole word through `at` in one direction, as cell numbers. */
function run(cells: (Tile | null)[], at: number, step: 1 | typeof SIZE): number[] {
  const inLine = (a: number, b: number) =>
    step === SIZE || Math.floor(a / SIZE) === Math.floor(b / SIZE);
  const filled = (n: number) => n >= 0 && n < SIZE * SIZE && inLine(n, at) && cells[n] !== null;
  let from = at;
  while (filled(from - step)) from -= step;
  const found = [from];
  while (filled(found.at(-1)! + step)) found.push(found.at(-1)! + step);
  return found;
}

/** Checks a placement and returns the words it makes with their points; changes nothing. */
function judge(state: State, place: NonNullable<Move['place']>) {
  const spots = place.map((p) => p.cell).sort((a, b) => a - b);
  if (new Set(spots).size !== spots.length || spots.some((s) => state.cells[s] !== null))
    throw new IllegalMove('cell_taken');
  const cells = [...state.cells];
  for (const p of place) cells[p.cell] = { letter: p.letter, blank: p.blank };

  const sameRow = spots.every((s) => Math.floor(s / SIZE) === Math.floor(spots[0]! / SIZE));
  const sameColumn = spots.every((s) => s % SIZE === spots[0]! % SIZE);
  if (!sameRow && !sameColumn) throw new IllegalMove('one_line');
  const along = sameRow && (spots.length > 1 || run(cells, spots[0]!, 1).length > 1) ? 1 : SIZE;
  const main = run(cells, spots[0]!, along);
  if (!spots.every((s) => main.includes(s))) throw new IllegalMove('gap_in_word');

  const first = state.cells.every((c) => c === null);
  if (first && !spots.includes(CENTRE)) throw new IllegalMove('start_in_centre');
  const across = along === 1 ? SIZE : 1;
  const words = [main, ...spots.map((s) => run(cells, s, across))].filter((w) => w.length > 1);
  const touches = words.some((w) => w.some((c) => state.cells[c] !== null));
  if (words.length === 0 || (!first && !touches)) throw new IllegalMove('not_connected');

  const spelled = words.map((w) => w.map((c) => cells[c]!.letter).join(''));
  if (!spelled.every(isWord)) throw new IllegalMove('not_a_word');

  let points = spots.length === RACK ? ALL_TILES_BONUS : 0;
  for (const word of words) {
    let sum = 0;
    let times = 1;
    for (const cell of word) {
      const tile = cells[cell]!;
      // A premium square counts only for the tile that covers it now.
      const premium = spots.includes(cell) ? PREMIUM[cell] : '.';
      const value = tile.blank ? 0 : valueOf(tile.letter);
      sum += value * (premium === 't' ? 3 : premium === 'd' ? 2 : 1);
      times *= premium === 'T' ? 3 : premium === 'D' ? 2 : 1;
    }
    points += sum * times;
  }
  return { cells, words: spelled, points };
}

const over = (state: State) =>
  state.idle >= MAX_IDLE || (state.bag.length === 0 && state.racks.some((r) => r.length === 0));

export const wordTiles: GameRules<State, Move, object, z.infer<typeof wordTilesView>> = {
  seats: { min: 2, max: 2 },
  options: z.object({}),
  start(_seats, _options, { random }) {
    const bag = shuffle(
      Object.entries(LETTERS).flatMap(([letter, [count]]) => Array<string>(count).fill(letter)),
      random,
    );
    return {
      cells: Array<Tile | null>(SIZE * SIZE).fill(null),
      racks: [bag.splice(0, RACK), bag.splice(0, RACK)],
      bag,
      scores: [0, 0],
      turn: random(2),
      idle: 0,
      last: null,
    };
  },
  play(state, seat, move, { random }) {
    if (seat !== state.turn) throw new IllegalMove('not_your_turn');
    const me = seat as 0 | 1;
    if (move.place) {
      const place = move.place.map((p) => ({ ...p, blank: p.blank ?? false }));
      const rack = without(
        state.racks[me],
        place.map((p) => (p.blank ? BLANK : p.letter)),
      );
      const { cells, words, points } = judge(state, place);
      state.cells = cells;
      state.scores[me] += points;
      state.racks[me] = [...rack, ...state.bag.splice(0, RACK - rack.length)];
      state.idle = 0;
      state.last = { seat, kind: 'word', words, points, cells: place.map((p) => p.cell) };
    } else if (move.swap) {
      if (state.bag.length < RACK) throw new IllegalMove('bag_low');
      const rack = without(state.racks[me], move.swap);
      state.racks[me] = [...rack, ...state.bag.splice(0, move.swap.length)];
      state.bag = shuffle([...state.bag, ...move.swap], random);
      state.idle += 1;
      state.last = { seat, kind: 'swap', words: [], points: 0, cells: [] };
    } else {
      if (!move.pass) throw new IllegalMove('illegal_move');
      state.idle += 1;
      state.last = { seat, kind: 'pass', words: [], points: 0, cells: [] };
    }
    state.turn = other(seat);
    // What is still in hand at the end counts against its owner.
    if (over(state))
      state.racks.forEach((rack, s) => {
        state.scores[s as 0 | 1] -= rack.reduce((sum, letter) => sum + valueOf(letter), 0);
      });
  },
  active: (state) => [state.turn],
  outcome: (state) => (over(state) ? byScore([...state.scores], 'most_points') : null),
  view: (state, seat) => ({
    game: 'SCRABBLE',
    size: SIZE,
    premium: PREMIUM,
    cells: state.cells.map((c) => c && { ...c, value: c.blank ? 0 : valueOf(c.letter) }),
    rack: (state.racks[seat as 0 | 1] ?? []).map((letter) => ({ letter, value: valueOf(letter) })),
    left: state.bag.length,
    scores: state.scores,
    last: state.last,
  }),
};
