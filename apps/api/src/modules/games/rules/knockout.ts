import { z } from 'zod';
import { flick, launch, replaySchema, roll } from './physics.js';
import { byScore, drawn, type GameRules, IllegalMove, type Seat, won } from './rules.js';

const SIZE = 100;
const CENTRE = SIZE / 2;
const PUCK = 4.2;
const EACH = 4;
const FASTEST = 190;
const WIDEST = 46;
/** The floor gets smaller every round, so that nobody can hide for ever. */
const SHRINK = 4;
const MAX_ROUNDS = 8;

interface Puck {
  id: number;
  x: number;
  y: number;
}
const flickOf = z.object({ puck: z.number().int().min(0), ...flick });
type Flick = z.infer<typeof flickOf>;

interface State {
  pucks: Puck[];
  round: number;
  /** What each seat has planned, kept secret until both are in. */
  plans: [Flick[] | null, Flick[] | null];
  last: { round: number; radius: number; before: Puck[]; replay: z.infer<typeof replaySchema> } | null; // prettier-ignore
}

export const knockoutMove = z.object({
  game: z.literal('KNOCKOUT'),
  /** One flick for each of my pucks; a puck left out stays where it is. */
  flicks: z.array(flickOf).max(EACH),
});
const puckSchema = z.object({ id: z.number().int(), x: z.number(), y: z.number() });
export const knockoutView = z.object({
  game: z.literal('KNOCKOUT'),
  size: z.number(),
  radius: z.number(),
  /** The floor now. Whoever slides over its edge is out. */
  floor: z.number(),
  /** Even numbers belong to seat 0, odd ones to seat 1. */
  pucks: z.array(puckSchema),
  round: z.number().int(),
  rounds: z.number().int(),
  /** Who has already decided this round. */
  ready: z.array(z.boolean()),
  last: z
    .object({
      round: z.number().int(),
      radius: z.number(),
      before: z.array(puckSchema),
      replay: replaySchema,
    })
    .nullable(),
});

const floorOf = (round: number) => WIDEST - (round - 1) * SHRINK;
const alive = (state: State) =>
  [0, 1].map((seat) => state.pucks.filter((p) => p.id % 2 === seat).length);

export const knockout: GameRules<
  State,
  z.infer<typeof knockoutMove>,
  object,
  z.infer<typeof knockoutView>
> = {
  seats: { min: 2, max: 2 },
  options: z.object({}),
  start: () => ({
    // Two rows of four facing each other.
    pucks: Array.from({ length: EACH * 2 }, (_, id) => ({
      id,
      x: CENTRE + (Math.floor(id / 2) - (EACH - 1) / 2) * 13,
      y: CENTRE + (id % 2 === 0 ? 20 : -20),
    })),
    round: 1,
    plans: [null, null],
    last: null,
  }),
  play(state, seat, { flicks }) {
    const me = seat as 0 | 1;
    if (state.plans[me]) throw new IllegalMove('not_your_turn');
    const chosen = flicks.map((f) => f.puck);
    const mine = (id: number) => id % 2 === seat && state.pucks.some((p) => p.id === id);
    if (new Set(chosen).size !== chosen.length || !chosen.every(mine))
      throw new IllegalMove('illegal_move');
    state.plans[me] = flicks;
    if (state.plans.includes(null)) return;

    const plans = new Map(state.plans.flatMap((p) => p!).map((f) => [f.puck, f]));
    const floor = floorOf(state.round);
    const before = state.pucks;
    const { bodies, replay } = roll(
      before.map((p) => {
        const plan = plans.get(p.id);
        return { ...p, ...((plan && launch(plan, FASTEST)) ?? { vx: 0, vy: 0 }) };
      }),
      {
        radius: PUCK,
        friction: 75,
        bounce: 0.95,
        leaves: (b) => Math.hypot(b.x - CENTRE, b.y - CENTRE) > floor,
      },
    );
    state.last = { round: state.round, radius: floor, before, replay };
    state.round += 1;
    state.plans = [null, null];
    // Then the edge comes closer, and takes whoever stood on it.
    const next = floorOf(state.round);
    state.pucks = bodies
      .filter((b) => Math.hypot(b.x - CENTRE, b.y - CENTRE) <= next)
      .map(({ id, x, y }) => ({ id, x, y }));
  },
  active: (state) => [0, 1].filter((seat: Seat) => state.plans[seat as 0 | 1] === null),
  outcome(state) {
    const [a, b] = alive(state) as [number, number];
    if (a === 0 && b === 0) return drawn('all_out', [0, 0]);
    if (a === 0 || b === 0) return won(a > 0 ? 0 : 1, 'last_standing', [a, b]);
    return state.round > MAX_ROUNDS ? byScore([a, b], 'most_left') : null;
  },
  view: (state) => ({
    game: 'KNOCKOUT',
    size: SIZE,
    radius: PUCK,
    floor: floorOf(state.round),
    pucks: state.pucks,
    round: state.round,
    rounds: MAX_ROUNDS,
    ready: state.plans.map((p) => p !== null),
    last: state.last,
  }),
};
