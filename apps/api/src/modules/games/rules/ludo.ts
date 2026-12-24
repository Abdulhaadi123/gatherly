import { z } from 'zod';
import { type GameRules, IllegalMove, other, type Seat, won } from './rules.js';

export const TOKENS = 4;
/** Squares on the ring everybody walks. */
export const RING = 52;
/** Steps from the start square to home: 51 on the ring, then the six of the own colour. */
export const HOME = 56;
const LAST_ON_RING = 50;
/** Each seat enters the ring on the opposite side. */
export const ENTRY = [0, 26] as const;
/** Star squares: nobody is captured here. */
export const SAFE = [0, 8, 13, 21, 26, 34, 39, 47];

interface State {
  /** Steps walked by each token: -1 still in the yard, HOME when finished. */
  tokens: [number[], number[]];
  turn: Seat;
  /** What was rolled and waits for a token to be chosen. */
  die: number | null;
  sixes: number;
  last: { seat: Seat; die: number; token: number | null; captured: boolean } | null;
}

export const ludoMove = z.object({
  game: z.literal('LUDO'),
  /** Which token to move. Leave out to roll. */
  token: z
    .number()
    .int()
    .min(0)
    .max(TOKENS - 1)
    .optional(),
});
export const ludoView = z.object({
  game: z.literal('LUDO'),
  tokens: z.array(z.array(z.number().int())),
  die: z.number().int().nullable(),
  /** Tokens I may move with this roll. */
  movable: z.array(z.number().int()),
  last: z
    .object({
      seat: z.number().int(),
      die: z.number().int(),
      token: z.number().int().nullable(),
      captured: z.boolean(),
    })
    .nullable(),
});

/** The ring square a token stands on, or null in the yard and on the last stretch. */
export const square = (seat: Seat, steps: number): number | null =>
  steps < 0 || steps > LAST_ON_RING ? null : (ENTRY[seat]! + steps) % RING;

function movable(state: State): number[] {
  const { die } = state;
  if (die === null) return [];
  return state.tokens[state.turn as 0 | 1].flatMap((steps, token) =>
    (steps === -1 ? die === 6 : steps + die <= HOME) ? [token] : [],
  );
}

function pass(state: State) {
  state.turn = other(state.turn);
  state.die = null;
  state.sixes = 0;
}

export const ludo: GameRules<State, z.infer<typeof ludoMove>, object, z.infer<typeof ludoView>> = {
  seats: { min: 2, max: 2 },
  options: z.object({}),
  start: (_seats, _options, { random }) => ({
    tokens: [Array<number>(TOKENS).fill(-1), Array<number>(TOKENS).fill(-1)],
    turn: random(2),
    die: null,
    sixes: 0,
    last: null,
  }),
  play(state, seat, { token }, { random }) {
    if (seat !== state.turn) throw new IllegalMove('not_your_turn');
    if (state.die === null) {
      if (token !== undefined) throw new IllegalMove('roll_first');
      const die = random(6) + 1;
      state.die = die;
      state.sixes = die === 6 ? state.sixes + 1 : 0;
      state.last = { seat, die, token: null, captured: false };
      // Three sixes in a row lose the turn, and so does a roll nothing can use.
      if (state.sixes === 3 || movable(state).length === 0) pass(state);
      return;
    }
    if (token === undefined || !movable(state).includes(token))
      throw new IllegalMove('illegal_move');
    const { die } = state;
    const mine = state.tokens[seat as 0 | 1];
    mine[token] = mine[token] === -1 ? 0 : mine[token]! + die;
    const at = square(seat, mine[token]!);
    const theirs = state.tokens[other(seat) as 0 | 1];
    let captured = false;
    if (at !== null && !SAFE.includes(at)) {
      const hit = theirs.flatMap((steps, i) => (square(other(seat), steps) === at ? [i] : []));
      // Two on one square protect each other.
      if (hit.length === 1) {
        theirs[hit[0]!] = -1;
        captured = true;
      }
    }
    state.last = { seat, die, token, captured };
    state.die = null;
    // A six, a capture or a token brought home earns another roll.
    if (die !== 6 && !captured && mine[token] !== HOME) pass(state);
  },
  active: (state) => [state.turn],
  outcome(state) {
    const scores = state.tokens.map((t) => t.filter((steps) => steps === HOME).length);
    const winner = scores.indexOf(TOKENS);
    return winner === -1 ? null : won(winner, 'all_home', scores);
  },
  view: (state, seat) => ({
    game: 'LUDO',
    tokens: state.tokens,
    die: state.die,
    movable: seat === state.turn ? movable(state) : [],
    last: state.last,
  }),
};
