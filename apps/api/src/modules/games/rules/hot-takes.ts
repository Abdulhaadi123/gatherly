import { z } from 'zod';
import { HOT_TAKES } from './content/hot-takes.js';
import { advanceRounds, isOpen, isOver, nextChange, type Pace, type Rounds } from './rounds.js';
import { byScore, type GameRules, IllegalMove, shuffle } from './rules.js';

const PACE: Pace = { rounds: 8, openMs: 20_000, showMs: 6000 };
/** For knowing what the others would say. */
const RIGHT_GUESS = 100;

const text = z.object({ en: z.string(), ar: z.string() });
interface State extends Rounds {
  takes: z.infer<typeof text>[];
  scores: number[];
  given: ({ agree: boolean; guess: boolean } | null)[];
}

export const hotTakesMove = z.object({
  game: z.literal('HOT_TAKES'),
  round: z.number().int().min(0),
  /** What I think. */
  agree: z.boolean(),
  /** What I expect most people here to think. */
  guess: z.boolean(),
});
export const hotTakesView = z.object({
  game: z.literal('HOT_TAKES'),
  round: z.number().int(),
  rounds: z.number().int(),
  open: z.boolean(),
  take: text.nullable(),
  mine: z.object({ agree: z.boolean(), guess: z.boolean() }).nullable(),
  /** Shown once the round has closed. */
  result: z
    .object({ agree: z.number().int(), disagree: z.number().int(), points: z.number().int() })
    .nullable(),
  answered: z.number().int(),
  msLeft: z.number().int().nullable(),
  openMs: z.number().int(),
  scores: z.array(z.number().int()),
});

function count(state: State) {
  const agree = state.given.filter((g) => g?.agree).length;
  const disagree = state.given.filter((g) => g && !g.agree).length;
  return { agree, disagree };
}
/** An even split makes both guesses right. */
const guessed = (state: State, seat: number): boolean => {
  const { agree, disagree } = count(state);
  const mine = state.given[seat];
  return !!mine && (agree === disagree || mine.guess === agree > disagree);
};
const settle = (state: State) => {
  state.scores = state.scores.map((s, seat) => s + (guessed(state, seat) ? RIGHT_GUESS : 0));
};

export const hotTakes: GameRules<
  State,
  z.infer<typeof hotTakesMove>,
  object,
  z.infer<typeof hotTakesView>
> = {
  seats: { min: 3, max: 50 },
  options: z.object({}),
  start: (seats, _options, { now, random }) => ({
    takes: shuffle(HOT_TAKES, random).slice(0, PACE.rounds),
    round: 0,
    openedAt: now,
    closedAt: null,
    scores: Array<number>(seats).fill(0),
    given: Array<null>(seats).fill(null),
  }),
  play(state, seat, { round, agree, guess }, { now }) {
    if (round !== state.round || !isOpen(state, PACE)) return;
    if (state.given[seat]) throw new IllegalMove('already_answered');
    state.given[seat] = { agree, guess };
    if (!state.given.every((g) => g !== null)) return;
    state.closedAt = now;
    settle(state);
  },
  advance(state, now) {
    const onOpen = () => (state.given = state.given.map(() => null));
    advanceRounds(state, PACE, now, { onClose: () => settle(state), onOpen });
  },
  nextAt: (state) => nextChange(state, PACE),
  active: (state) =>
    isOpen(state, PACE) ? state.given.flatMap((g, seat) => (g ? [] : [seat])) : [],
  outcome: (state) => (isOver(state, PACE) ? byScore([...state.scores], 'most_points') : null),
  view(state, seat, now) {
    const over = isOver(state, PACE);
    const open = isOpen(state, PACE);
    const next = nextChange(state, PACE);
    return {
      game: 'HOT_TAKES',
      round: Math.min(state.round, PACE.rounds - 1),
      rounds: PACE.rounds,
      open,
      take: over ? null : state.takes[state.round]!,
      mine: state.given[seat] ?? null,
      result:
        open || over ? null : { ...count(state), points: guessed(state, seat) ? RIGHT_GUESS : 0 },
      answered: state.given.filter(Boolean).length,
      msLeft: next === null ? null : Math.max(0, next - now),
      openMs: PACE.openMs,
      scores: state.scores,
    };
  },
};
