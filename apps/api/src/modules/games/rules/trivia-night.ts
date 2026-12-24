import { z } from 'zod';
import { TRIVIA } from './content/trivia.js';
import { advanceRounds, isOpen, isOver, nextChange, type Pace, type Rounds } from './rounds.js';
import { byScore, type GameRules, IllegalMove, shuffle } from './rules.js';

const PACE: Pace = { rounds: 10, openMs: 15_000, showMs: 5000 };
/** A right answer is worth this much at once, and half of it at the last moment. */
const FULL = 1000;

const text = z.object({ en: z.string(), ar: z.string() });
interface Question {
  question: z.infer<typeof text>;
  answers: z.infer<typeof text>[];
  right: number;
}
interface State extends Rounds {
  questions: Question[];
  scores: number[];
  /** What each seat answered in this round, and how fast. */
  given: ({ choice: number; points: number } | null)[];
}

export const triviaMove = z.object({
  game: z.literal('TRIVIA_NIGHT'),
  round: z.number().int().min(0),
  choice: z.number().int().min(0).max(3),
});
export const triviaView = z.object({
  game: z.literal('TRIVIA_NIGHT'),
  round: z.number().int(),
  rounds: z.number().int(),
  open: z.boolean(),
  question: text.nullable(),
  answers: z.array(text),
  /** Shown once the question has closed. */
  right: z.number().int().nullable(),
  myChoice: z.number().int().nullable(),
  myPoints: z.number().int(),
  answered: z.number().int(),
  msLeft: z.number().int().nullable(),
  openMs: z.number().int(),
  scores: z.array(z.number().int()),
});

export const triviaNight: GameRules<
  State,
  z.infer<typeof triviaMove>,
  object,
  z.infer<typeof triviaView>
> = {
  seats: { min: 2, max: 50 },
  options: z.object({}),
  start(seats, _options, { now, random }) {
    const questions = shuffle(TRIVIA, random)
      .slice(0, PACE.rounds)
      .map(({ question, answers }) => {
        const order = shuffle([0, 1, 2, 3], random);
        return { question, answers: order.map((i) => answers[i]!), right: order.indexOf(0) };
      });
    return {
      questions,
      round: 0,
      openedAt: now,
      closedAt: null,
      scores: Array<number>(seats).fill(0),
      given: Array<null>(seats).fill(null),
    };
  },
  play(state, seat, { round, choice }, { now }) {
    // An answer that was on its way when the question closed simply does not count.
    if (round !== state.round || !isOpen(state, PACE)) return;
    if (state.given[seat]) throw new IllegalMove('already_answered');
    const late = Math.min(1, Math.max(0, now - state.openedAt) / PACE.openMs);
    const points = choice === state.questions[round]!.right ? Math.round(FULL * (1 - late / 2)) : 0;
    state.given[seat] = { choice, points };
    if (state.given.every((g) => g !== null)) state.closedAt = now;
    // Counted right away, but shown only when the question closes.
    state.scores[seat]! += points;
  },
  advance(state, now) {
    const onOpen = () => (state.given = state.given.map(() => null));
    advanceRounds(state, PACE, now, { onOpen });
  },
  nextAt: (state) => nextChange(state, PACE),
  active: (state) =>
    isOpen(state, PACE) ? state.given.flatMap((g, seat) => (g ? [] : [seat])) : [],
  outcome: (state) => (isOver(state, PACE) ? byScore([...state.scores], 'most_points') : null),
  view(state, seat, now) {
    const over = isOver(state, PACE);
    const open = isOpen(state, PACE);
    const current = over ? null : state.questions[state.round]!;
    const next = nextChange(state, PACE);
    const mine = state.given[seat] ?? null;
    return {
      game: 'TRIVIA_NIGHT',
      round: Math.min(state.round, PACE.rounds - 1),
      rounds: PACE.rounds,
      open,
      question: current?.question ?? null,
      answers: current?.answers ?? [],
      right: open || !current ? null : current.right,
      myChoice: mine?.choice ?? null,
      myPoints: open ? 0 : (mine?.points ?? 0),
      answered: state.given.filter(Boolean).length,
      msLeft: next === null ? null : Math.max(0, next - now),
      openMs: PACE.openMs,
      // While a question is open nobody can tell from the score whether an answer was right.
      scores: open ? state.scores.map((s, i) => s - (state.given[i]?.points ?? 0)) : state.scores,
    };
  },
};
