import { z } from 'zod';
import { DRAWING_WORDS } from './content/drawing-words.js';
import { byScore, type GameRules, IllegalMove, other, type Seat, shuffle } from './rules.js';

/** Everybody draws twice. */
const ROUNDS = 4;
const CHOICES = 3;
const DRAW_MS = 80_000;
const SHOW_MS = 6000;
const MAX_STROKES = 200;
/** Two characters per coordinate on a 256 x 256 grid, four per point, at most 80 points. */
const STROKE = /^([0-9a-f]{4}){1,80}$/;

const wordSchema = z.object({ en: z.string(), ar: z.string() });
type Word = z.infer<typeof wordSchema>;
interface Stroke {
  colour: number;
  width: number;
  points: string;
}

interface State {
  round: number;
  phase: 'ready' | 'choose' | 'draw' | 'show';
  ready: [boolean, boolean];
  choices: Word[];
  word: Word | null;
  strokes: Stroke[];
  guesses: string[];
  solved: boolean;
  /** When this phase ends by itself. */
  until: number | null;
  scores: [number, number];
  /** The words still to come, already mixed. */
  words: Word[];
}

export const drawMove = z.object({
  game: z.literal('DRAW_AND_GUESS'),
  /** Both are looking: the round may begin. */
  ready: z.literal(true).optional(),
  choose: z
    .number()
    .int()
    .min(0)
    .max(CHOICES - 1)
    .optional(),
  stroke: z
    .object({
      colour: z.number().int().min(0).max(9),
      width: z.number().int().min(1).max(3),
      /** xxyy in hexadecimal for every point. */
      points: z.string().regex(STROKE),
    })
    .optional(),
  undo: z.literal(true).optional(),
  clear: z.literal(true).optional(),
  guess: z.string().trim().min(1).max(40).optional(),
});
export const drawView = z.object({
  game: z.literal('DRAW_AND_GUESS'),
  round: z.number().int(),
  rounds: z.number().int(),
  phase: z.enum(['ready', 'choose', 'draw', 'show']),
  drawer: z.number().int(),
  ready: z.array(z.boolean()),
  choices: z.array(wordSchema),
  /** For the one who draws; for the other once the round is over. */
  word: wordSchema.nullable(),
  /** Letters per word of the answer, as a hint. */
  hint: z.object({ en: z.array(z.number().int()), ar: z.array(z.number().int()) }).nullable(),
  strokes: z.array(
    z.object({ colour: z.number().int(), width: z.number().int(), points: z.string() }),
  ),
  guesses: z.array(z.string()),
  solved: z.boolean(),
  msLeft: z.number().int().nullable(),
  scores: z.array(z.number().int()),
});

const drawerOf = (state: State): Seat => state.round % 2;
const lengths = (words: string) => words.split(' ').map((w) => [...w].length);
/** Capitals, spaces, accents and the Arabic article make no difference to a guess. */
const plain = (text: string) =>
  text
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f\u064b-\u0652]/g, '')
    .replace(/[أإآ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/[^\p{L}\p{N}]/gu, '')
    .replace(/^ال/, '');

export const drawAndGuess: GameRules<
  State,
  z.infer<typeof drawMove>,
  object,
  z.infer<typeof drawView>
> = {
  seats: { min: 2, max: 2 },
  options: z.object({}),
  start(_seats, _options, { random }) {
    const words = shuffle(DRAWING_WORDS, random).slice(0, ROUNDS * CHOICES);
    return {
      round: 0,
      phase: 'ready',
      ready: [false, false],
      choices: words.splice(0, CHOICES),
      word: null,
      strokes: [],
      guesses: [],
      solved: false,
      until: null,
      scores: [0, 0],
      words,
    };
  },
  play(state, seat, move, { now }) {
    const drawing = seat === drawerOf(state);
    if (move.ready) {
      if (state.phase !== 'ready') return;
      state.ready[seat as 0 | 1] = true;
      if (state.ready.every(Boolean)) state.phase = 'choose';
      return;
    }
    if (move.choose !== undefined) {
      if (state.phase !== 'choose' || !drawing) throw new IllegalMove('not_your_turn');
      state.word = state.choices[move.choose]!;
      state.phase = 'draw';
      state.until = now + DRAW_MS;
      return;
    }
    // A stroke or a guess that arrives just after the bell is not worth an error message.
    if (state.phase !== 'draw') return;
    if (move.guess !== undefined) {
      if (drawing) throw new IllegalMove('not_your_turn');
      const guess = plain(move.guess);
      if (guess !== plain(state.word!.en) && guess !== plain(state.word!.ar)) {
        state.guesses = [...state.guesses, move.guess].slice(-20);
        return;
      }
      const left = Math.max(0, state.until! - now) / DRAW_MS;
      state.scores[seat as 0 | 1] += 100 + Math.round(left * 100);
      // A drawing that was understood is worth something too.
      state.scores[other(seat) as 0 | 1] += 50;
      state.solved = true;
      state.phase = 'show';
      state.until = now + SHOW_MS;
      return;
    }
    if (!drawing) throw new IllegalMove('not_your_turn');
    if (move.stroke) {
      if (state.strokes.length >= MAX_STROKES) throw new IllegalMove('drawing_full');
      state.strokes.push(move.stroke);
    } else if (move.undo) state.strokes.pop();
    else if (move.clear) state.strokes = [];
  },
  advance(state, now) {
    if (state.until === null || now < state.until) return;
    if (state.phase === 'draw') {
      state.phase = 'show';
      state.until += SHOW_MS;
      this.advance!(state, now);
    } else if (state.phase === 'show') {
      state.round += 1;
      state.phase = 'ready';
      state.until = null;
      if (state.round >= ROUNDS) return;
      Object.assign(state, {
        ready: [false, false],
        choices: state.words.splice(0, CHOICES),
        word: null,
        strokes: [],
        guesses: [],
        solved: false,
      });
    }
  },
  nextAt: (state) => state.until,
  active(state) {
    if (state.phase === 'ready') return [0, 1].filter((seat) => !state.ready[seat as 0 | 1]);
    return state.phase === 'show' ? [] : [drawerOf(state)];
  },
  outcome: (state) => (state.round >= ROUNDS ? byScore([...state.scores], 'most_points') : null),
  view(state, seat, now) {
    const drawing = seat === drawerOf(state);
    const { word, phase } = state;
    return {
      game: 'DRAW_AND_GUESS',
      round: Math.min(state.round, ROUNDS - 1),
      rounds: ROUNDS,
      phase,
      drawer: drawerOf(state),
      ready: state.ready,
      choices: phase === 'choose' && drawing ? state.choices : [],
      word: drawing || phase === 'show' || state.round >= ROUNDS ? word : null,
      hint: word && { en: lengths(word.en), ar: lengths(word.ar) },
      strokes: state.strokes,
      guesses: state.guesses,
      solved: state.solved,
      msLeft: state.until === null ? null : Math.max(0, state.until - now),
      scores: state.scores,
    };
  },
};
