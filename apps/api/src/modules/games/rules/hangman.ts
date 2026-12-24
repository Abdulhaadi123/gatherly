import { z } from 'zod';
import {
  type GameRules,
  IllegalMove,
  other,
  type Outcome,
  type Seat,
  won,
  drawn,
} from './rules.js';
import { isWord } from './words.js';

export const LIVES = 6;

interface State {
  /** The word each seat set, for the other one to guess. */
  words: [string | null, string | null];
  /** The letters each seat has tried on the other's word. */
  tried: [string, string];
}

export const hangmanMove = z.object({
  game: z.literal('HANGMAN'),
  /** At the start: the word the other person will guess. */
  word: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z]{4,12}$/)
    .optional(),
  letter: z
    .string()
    .toUpperCase()
    .regex(/^[A-Z]$/)
    .optional(),
});

const gallows = z.object({
  /** The word so far; null where a letter is still missing. */
  letters: z.array(z.string().nullable()),
  tried: z.string(),
  mistakes: z.number().int(),
  solved: z.boolean(),
  done: z.boolean(),
});
export const hangmanView = z.object({
  game: z.literal('HANGMAN'),
  phase: z.enum(['set_word', 'guess']),
  lives: z.number().int(),
  myWord: z.string().nullable(),
  /** The word I am guessing. */
  mine: gallows.nullable(),
  /** How the other person is doing with my word. */
  theirs: gallows.nullable(),
});

function progress(word: string, tried: string, reveal: boolean): z.infer<typeof gallows> {
  const mistakes = [...tried].filter((l) => !word.includes(l)).length;
  const solved = [...word].every((l) => tried.includes(l));
  const done = solved || mistakes >= LIVES;
  return {
    letters: [...word].map((l) => (tried.includes(l) || (done && reveal) ? l : null)),
    tried,
    mistakes,
    solved,
    done,
  };
}

/** How `seat` is doing with the other one's word. */
const board = (state: State, seat: Seat, reveal = true) => {
  const word = state.words[other(seat) as 0 | 1];
  return word === null ? null : progress(word, state.tried[seat as 0 | 1], reveal);
};
const ready = (state: State) => state.words.every((w) => w !== null);

export const hangman: GameRules<
  State,
  z.infer<typeof hangmanMove>,
  object,
  z.infer<typeof hangmanView>
> = {
  seats: { min: 2, max: 2 },
  options: z.object({}),
  start: () => ({ words: [null, null], tried: ['', ''] }),
  play(state, seat, { word, letter }) {
    const me = seat as 0 | 1;
    if (!ready(state)) {
      if (state.words[me] !== null) throw new IllegalMove('not_your_turn');
      if (!word || !isWord(word)) throw new IllegalMove('not_a_word');
      state.words[me] = word;
      return;
    }
    if (!letter) throw new IllegalMove('illegal_move');
    if (board(state, seat)!.done) throw new IllegalMove('not_your_turn');
    if (state.tried[me].includes(letter)) throw new IllegalMove('letter_used');
    state.tried[me] += letter;
  },
  // Both guess at their own pace: nobody has to wait for the other.
  active: (state) =>
    [0, 1].filter((seat) =>
      ready(state) ? !board(state, seat)!.done : state.words[seat as 0 | 1] === null,
    ),
  outcome(state): Outcome | null {
    if (!ready(state)) return null;
    const [a, b] = [board(state, 0)!, board(state, 1)!];
    if (!a.done || !b.done) return null;
    // Fewer mistakes is better, and not finding the word is worse than any number of them.
    const cost = (g: typeof a) => (g.solved ? g.mistakes : LIVES + 1);
    if (cost(a) === cost(b)) return drawn('same_mistakes');
    return won(cost(a) < cost(b) ? 0 : 1, 'fewer_mistakes');
  },
  view: (state, seat) => ({
    game: 'HANGMAN',
    phase: ready(state) ? 'guess' : 'set_word',
    lives: LIVES,
    myWord: state.words[seat as 0 | 1],
    mine: ready(state) ? board(state, seat) : null,
    theirs: ready(state) ? board(state, other(seat)) : null,
  }),
};
