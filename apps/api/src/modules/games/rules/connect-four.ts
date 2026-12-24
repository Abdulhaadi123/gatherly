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

export const COLUMNS = 7;
export const ROWS = 6;

interface State {
  /** Row by row from the top; -1 is empty, otherwise the seat. */
  cells: number[];
  turn: Seat;
  last: number | null;
  line: number[];
}

export const connectFourMove = z.object({
  game: z.literal('CONNECT_FOUR'),
  column: z
    .number()
    .int()
    .min(0)
    .max(COLUMNS - 1),
});
export const connectFourView = z.object({
  game: z.literal('CONNECT_FOUR'),
  /** 42 cells row by row from the top: -1 empty, otherwise the seat that owns the disc. */
  cells: z.array(z.number().int()),
  last: z.number().int().nullable(),
  /** The four that won. */
  line: z.array(z.number().int()),
});

const DIRECTIONS = [
  [0, 1],
  [1, 0],
  [1, 1],
  [1, -1],
] as const;

/** The four or more in a row through `at`, or nothing. */
function lineThrough(cells: number[], at: number): number[] {
  const seat = cells[at];
  const row = Math.floor(at / COLUMNS);
  const column = at % COLUMNS;
  for (const [dr, dc] of DIRECTIONS) {
    const found = [at];
    for (const way of [1, -1]) {
      for (let step = 1; step < 4; step += 1) {
        const r = row + dr * step * way;
        const c = column + dc * step * way;
        if (r < 0 || r >= ROWS || c < 0 || c >= COLUMNS) break;
        if (cells[r * COLUMNS + c] !== seat) break;
        found.push(r * COLUMNS + c);
      }
    }
    if (found.length >= 4) return found.sort((a, b) => a - b);
  }
  return [];
}

export const connectFour: GameRules<
  State,
  z.infer<typeof connectFourMove>,
  object,
  z.infer<typeof connectFourView>
> = {
  seats: { min: 2, max: 2 },
  options: z.object({}),
  start: (_seats, _options, { random }) => ({
    cells: Array<number>(COLUMNS * ROWS).fill(-1),
    turn: random(2),
    last: null,
    line: [],
  }),
  play(state, seat, { column }) {
    if (seat !== state.turn) throw new IllegalMove('not_your_turn');
    let row = ROWS - 1;
    while (row >= 0 && state.cells[row * COLUMNS + column] !== -1) row -= 1;
    if (row < 0) throw new IllegalMove('column_full');
    const at = row * COLUMNS + column;
    state.cells[at] = seat;
    state.last = at;
    state.line = lineThrough(state.cells, at);
    state.turn = other(seat);
  },
  active: (state) => [state.turn],
  outcome(state): Outcome | null {
    if (state.line.length > 0) return won(state.cells[state.line[0]!]!, 'four_in_a_row');
    return state.cells.includes(-1) ? null : drawn('board_full');
  },
  view: ({ cells, last, line }) => ({ game: 'CONNECT_FOUR', cells, last, line }),
};
