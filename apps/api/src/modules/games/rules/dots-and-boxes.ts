import { z } from 'zod';
import { byScore, type GameRules, IllegalMove, other, type Seat } from './rules.js';

/** Boxes along one side. An odd number of boxes, so there is always a winner. */
export const SIDE = 5;
const ACROSS = (SIDE + 1) * SIDE;
export const LINES = ACROSS * 2;

interface State {
  /** First the lines lying flat, row by row; then the upright ones, row by row. -1 is not drawn. */
  lines: number[];
  boxes: number[];
  turn: Seat;
  last: number | null;
}

export const dotsMove = z.object({
  game: z.literal('DOTS_AND_BOXES'),
  line: z
    .number()
    .int()
    .min(0)
    .max(LINES - 1),
});
export const dotsView = z.object({
  game: z.literal('DOTS_AND_BOXES'),
  side: z.number().int(),
  /** Flat lines row by row, then upright ones row by row: -1 not drawn, otherwise who drew it. */
  lines: z.array(z.number().int()),
  boxes: z.array(z.number().int()),
  last: z.number().int().nullable(),
});

/** The four lines around a box. */
export function around(box: number): [number, number, number, number] {
  const row = Math.floor(box / SIDE);
  const column = box % SIDE;
  const left = ACROSS + row * (SIDE + 1) + column;
  return [box, box + SIDE, left, left + 1];
}

const score = (boxes: number[]) => [0, 1].map((seat) => boxes.filter((b) => b === seat).length);

export const dotsAndBoxes: GameRules<
  State,
  z.infer<typeof dotsMove>,
  object,
  z.infer<typeof dotsView>
> = {
  seats: { min: 2, max: 2 },
  options: z.object({}),
  start: (_seats, _options, { random }) => ({
    lines: Array<number>(LINES).fill(-1),
    boxes: Array<number>(SIDE * SIDE).fill(-1),
    turn: random(2),
    last: null,
  }),
  play(state, seat, { line }) {
    if (seat !== state.turn) throw new IllegalMove('not_your_turn');
    if (state.lines[line] !== -1) throw new IllegalMove('line_taken');
    state.lines[line] = seat;
    state.last = line;
    let closed = false;
    state.boxes.forEach((owner, box) => {
      if (owner !== -1 || !around(box).every((l) => state.lines[l] !== -1)) return;
      state.boxes[box] = seat;
      closed = true;
    });
    // Closing a box earns another line.
    if (!closed) state.turn = other(seat);
  },
  active: (state) => [state.turn],
  outcome: (state) => (state.boxes.includes(-1) ? null : byScore(score(state.boxes), 'most_boxes')),
  view: ({ lines, boxes, last }) => ({ game: 'DOTS_AND_BOXES', side: SIDE, lines, boxes, last }),
};
