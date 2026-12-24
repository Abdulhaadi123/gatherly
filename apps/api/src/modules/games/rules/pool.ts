import { z } from 'zod';
import { type Body, flick, launch, replaySchema, roll, type World } from './physics.js';
import {
  type GameRules,
  IllegalMove,
  other,
  type Outcome,
  type Seat,
  shuffle,
  won,
} from './rules.js';

export const WIDTH = 50;
export const HEIGHT = 100;
export const BALL = 1.4;
const FASTEST = 260;
const CUE = 0;
const EIGHT = 8;
/** The cue ball goes behind this line for the first shot. */
export const HEAD_LINE = 75;
const RACK_SPOT = { x: WIDTH / 2, y: 27 };
const CORNER_POCKET = 3;
const SIDE_POCKET = 2.8;
const SIDE_MOUTH = 2.3;

const table: World = {
  radius: BALL,
  friction: 42,
  bounce: 0.95,
  walls(b) {
    // The two middle pockets interrupt the cushion.
    const mouth = Math.abs(b.y - HEIGHT / 2) < SIDE_MOUTH;
    let turned = false;
    if (!mouth && ((b.x < BALL && b.vx < 0) || (b.x > WIDTH - BALL && b.vx > 0))) {
      b.x = b.x < BALL ? BALL : WIDTH - BALL;
      b.vx *= -0.8;
      turned = true;
    }
    if ((b.y < BALL && b.vy < 0) || (b.y > HEIGHT - BALL && b.vy > 0)) {
      b.y = b.y < BALL ? BALL : HEIGHT - BALL;
      b.vy *= -0.8;
      turned = true;
    }
    return turned;
  },
  leaves: (b) =>
    [0, WIDTH].some(
      (x) =>
        [0, HEIGHT].some((y) => Math.hypot(b.x - x, b.y - y) < CORNER_POCKET) ||
        // The middle pockets sit a little outside the table, so a ball along the rail runs past.
        Math.hypot(b.x - (x === 0 ? -1.5 : WIDTH + 1.5), b.y - HEIGHT / 2) < SIDE_POCKET,
    ),
};

type Group = 'solid' | 'stripe';
const groupOf = (ball: number): Group | null =>
  ball === CUE || ball === EIGHT ? null : ball < EIGHT ? 'solid' : 'stripe';

interface State {
  balls: { id: number; x: number; y: number }[];
  turn: Seat;
  /** Which balls belong to seat 0; null until the first one is potted. */
  first: Group | null;
  /** The player may put the cue ball where they like. */
  inHand: boolean;
  opened: boolean;
  shots: number;
  last: { seat: Seat; before: State['balls']; replay: z.infer<typeof replaySchema>; potted: number[]; foul: string | null } | null; // prettier-ignore
  ended: Outcome | null;
}

export const poolMove = z.object({
  game: z.literal('EIGHT_BALL_POOL'),
  ...flick,
  /** Where the cue ball goes, when it is in hand. */
  cue: z.object({ x: z.number(), y: z.number() }).optional(),
});
const ballSchema = z.object({ id: z.number().int(), x: z.number(), y: z.number() });
export const poolView = z.object({
  game: z.literal('EIGHT_BALL_POOL'),
  width: z.number(),
  height: z.number(),
  radius: z.number(),
  /** Ball 0 is the cue ball, 8 the black one, 1-7 solid, 9-15 striped. */
  balls: z.array(ballSchema),
  /** Per seat: which balls are theirs. Null until the first is potted. */
  groups: z.array(z.enum(['solid', 'stripe'])).nullable(),
  inHand: z.boolean(),
  /** For the first shot the cue ball stays behind this line. */
  headLine: z.number().nullable(),
  shots: z.number().int(),
  last: z
    .object({
      seat: z.number().int(),
      before: z.array(ballSchema),
      replay: replaySchema,
      potted: z.array(z.number().int()),
      foul: z.string().nullable(),
    })
    .nullable(),
});

const groups = (state: State): [Group, Group] | null =>
  state.first && [state.first, state.first === 'solid' ? 'stripe' : 'solid'];

function rack(random: (n: number) => number): State['balls'] {
  const rest = shuffle([1, 2, 3, 4, 5, 6, 7, 9, 10, 11, 12, 13, 14, 15], random);
  // One of each kind in the back corners and the black in the middle, as the rules ask.
  const take = (group: Group) =>
    rest.splice(
      rest.findIndex((b) => groupOf(b) === group),
      1,
    )[0]!;
  const corners = shuffle([take('solid'), take('stripe')], random);
  const gap = BALL * 2 + 0.05;
  const balls: State['balls'] = [{ id: CUE, x: WIDTH / 2, y: HEAD_LINE }];
  for (let row = 0; row < 5; row += 1) {
    for (let i = 0; i <= row; i += 1) {
      const id =
        row === 2 && i === 1
          ? EIGHT
          : row === 4 && (i === 0 || i === 4)
            ? corners.pop()!
            : rest.pop()!;
      balls.push({
        id,
        x: RACK_SPOT.x + (i - row / 2) * gap,
        y: RACK_SPOT.y - row * gap * 0.8661,
      });
    }
  }
  return balls;
}

/** A free place for the cue ball after it was potted. */
function respot(balls: State['balls'], id: number, x: number, y: number): void {
  let at = y;
  while (balls.some((b) => Math.hypot(b.x - x, b.y - at) < BALL * 2)) at += BALL;
  balls.push({ id, x, y: at });
}

export const pool: GameRules<State, z.infer<typeof poolMove>, object, z.infer<typeof poolView>> = {
  seats: { min: 2, max: 2 },
  options: z.object({}),
  start: (_seats, _options, { random }) => ({
    balls: rack(random),
    turn: random(2),
    first: null,
    inHand: true,
    opened: false,
    shots: 0,
    last: null,
    ended: null,
  }),
  play(state, seat, move) {
    if (seat !== state.turn) throw new IllegalMove('not_your_turn');
    const speed = launch(move, FASTEST);
    if (!speed) throw new IllegalMove('illegal_move');
    const balls = state.balls.map((b) => ({ ...b }));
    const cue = balls.find((b) => b.id === CUE)!;
    if (move.cue) {
      const { x, y } = move.cue;
      const inside = x >= BALL && x <= WIDTH - BALL && y >= BALL && y <= HEIGHT - BALL;
      const clear = balls.every((b) => b.id === CUE || Math.hypot(b.x - x, b.y - y) >= BALL * 2);
      if (!state.inHand || !inside || !clear || (!state.opened && y < HEAD_LINE))
        throw new IllegalMove('cue_place');
      Object.assign(cue, { x, y });
    }

    const mine = groups(state)?.[seat as 0 | 1] ?? null;
    const left = (group: Group) => balls.some((b) => groupOf(b.id) === group);
    const onEight = mine !== null && !left(mine);
    const bodies: Body[] = balls.map((b) => ({
      ...b,
      vx: 0,
      vy: 0,
      ...(b.id === CUE ? speed : {}),
    }));
    const shot = roll(bodies, table);
    const potted = shot.replay.gone.map((g) => g.id);
    const touched = shot.hits.find((h) => h.includes(CUE))?.find((id) => id !== CUE);

    let foul: string | null = null;
    if (potted.includes(CUE)) foul = 'cue_potted';
    else if (touched === undefined) foul = 'nothing_hit';
    else if (onEight ? touched !== EIGHT : touched === EIGHT || (mine && groupOf(touched) !== mine))
      foul = 'wrong_ball';

    const breaking = !state.opened;
    state.last = { seat, before: balls, replay: shot.replay, potted, foul };
    state.balls = shot.bodies.map(({ id, x, y }) => ({ id, x, y }));
    state.shots += 1;
    state.opened = true;

    if (potted.includes(EIGHT)) {
      if (breaking) respot(state.balls, EIGHT, RACK_SPOT.x, RACK_SPOT.y);
      else {
        state.ended =
          onEight && !foul ? won(seat, 'eight_potted') : won(other(seat), 'eight_too_early');
        return;
      }
    }
    if (potted.includes(CUE)) respot(state.balls, CUE, WIDTH / 2, HEAD_LINE);

    const colours = potted.filter((id) => groupOf(id));
    // The first ball potted by a clean shot after the break decides who plays what.
    if (!state.first && !breaking && !foul && colours.length > 0) {
      const kind = groupOf(colours[0]!)!;
      state.first = seat === 0 ? kind : kind === 'solid' ? 'stripe' : 'solid';
    }
    const now = groups(state)?.[seat as 0 | 1];
    const goesOn = !foul && colours.some((id) => !now || groupOf(id) === now);
    state.inHand = foul !== null;
    if (!goesOn) state.turn = other(seat);
  },
  active: (state) => (state.ended ? [] : [state.turn]),
  outcome: (state) => state.ended,
  view: (state) => ({
    game: 'EIGHT_BALL_POOL',
    width: WIDTH,
    height: HEIGHT,
    radius: BALL,
    balls: state.balls,
    groups: groups(state),
    inHand: state.inHand,
    headLine: state.opened ? null : HEAD_LINE,
    shots: state.shots,
    last: state.last,
  }),
};
