import { z } from 'zod';
import { flick, launch, replaySchema, roll, type World } from './physics.js';
import { byScore, type GameRules, IllegalMove, other, type Seat } from './rules.js';

const WIDTH = 50;
const HEIGHT = 100;
const PUCK = 2.6;
const EACH = 4;
const FASTEST = 150;
/** Pucks are let go from this line, anywhere between the two sides. */
const LINE = 92;
const TARGET = { x: 25, y: 24 };
export const RINGS = [
  { radius: 4, points: 10 },
  { radius: 8.5, points: 5 },
  { radius: 13, points: 3 },
  { radius: 18, points: 1 },
];

const lane: World = {
  radius: PUCK,
  friction: 60,
  bounce: 0.9,
  leaves: (b) => b.x < 0 || b.x > WIDTH || b.y < 0 || b.y > HEIGHT,
};

/** Puck numbers say whose they are: even for seat 0, odd for seat 1. */
const ownerOf = (id: number): Seat => id % 2;
interface Puck {
  id: number;
  x: number;
  y: number;
}
interface State {
  pucks: Puck[];
  thrown: [number, number];
  turn: Seat;
  last: { seat: Seat; before: Puck[]; replay: z.infer<typeof replaySchema> } | null;
}

export const bullseyeMove = z.object({
  game: z.literal('BULLSEYE'),
  x: z
    .number()
    .min(PUCK)
    .max(WIDTH - PUCK),
  ...flick,
});
const puckSchema = z.object({ id: z.number().int(), x: z.number(), y: z.number() });
export const bullseyeView = z.object({
  game: z.literal('BULLSEYE'),
  width: z.number(),
  height: z.number(),
  radius: z.number(),
  line: z.number(),
  target: z.object({ x: z.number(), y: z.number() }),
  rings: z.array(z.object({ radius: z.number(), points: z.number().int() })),
  /** Even numbers belong to seat 0, odd ones to seat 1. */
  pucks: z.array(puckSchema),
  left: z.array(z.number().int()),
  /** The number my next puck will have. */
  next: z.number().int(),
  scores: z.array(z.number().int()),
  throws: z.number().int(),
  last: z
    .object({ seat: z.number().int(), before: z.array(puckSchema), replay: replaySchema })
    .nullable(),
});

const worth = (p: Puck) =>
  RINGS.find((r) => Math.hypot(p.x - TARGET.x, p.y - TARGET.y) <= r.radius)?.points ?? 0;
const scores = (state: State) =>
  [0, 1].map((seat) =>
    state.pucks.filter((p) => ownerOf(p.id) === seat).reduce((sum, p) => sum + worth(p), 0),
  );

export const bullseye: GameRules<
  State,
  z.infer<typeof bullseyeMove>,
  object,
  z.infer<typeof bullseyeView>
> = {
  seats: { min: 2, max: 2 },
  options: z.object({}),
  start: (_seats, _options, { random }) => ({
    pucks: [],
    thrown: [0, 0],
    turn: random(2),
    last: null,
  }),
  play(state, seat, move) {
    if (seat !== state.turn) throw new IllegalMove('not_your_turn');
    const speed = launch(move, FASTEST);
    if (!speed || speed.vy >= 0) throw new IllegalMove('illegal_move');
    const mine = seat as 0 | 1;
    const puck = { id: state.thrown[mine] * 2 + seat, x: move.x, y: LINE };
    const before = [...state.pucks, puck];
    const { bodies, replay } = roll(
      before.map((p) => ({ ...p, vx: 0, vy: 0, ...(p === puck ? speed : {}) })),
      lane,
    );
    // A puck that never got away from the line is taken off, so it cannot block the next one.
    state.pucks = bodies.filter((b) => b.y < LINE - PUCK * 2).map(({ id, x, y }) => ({ id, x, y }));
    state.last = { seat, before, replay };
    state.thrown[mine] += 1;
    state.turn = other(seat);
  },
  active: (state) => [state.turn],
  outcome: (state) =>
    state.thrown.every((n) => n === EACH) ? byScore(scores(state), 'most_points') : null,
  view: (state, seat) => ({
    game: 'BULLSEYE',
    width: WIDTH,
    height: HEIGHT,
    radius: PUCK,
    line: LINE,
    target: TARGET,
    rings: RINGS,
    pucks: state.pucks,
    left: state.thrown.map((n) => EACH - n),
    next: (state.thrown[seat as 0 | 1] ?? 0) * 2 + seat,
    scores: scores(state),
    throws: state.thrown[0] + state.thrown[1],
    last: state.last,
  }),
};
