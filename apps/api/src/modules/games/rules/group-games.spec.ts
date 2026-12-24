import { DRAWING_WORDS } from './content/drawing-words.js';
import { HOT_TAKES } from './content/hot-takes.js';
import { TRIVIA } from './content/trivia.js';
import { drawAndGuess } from './draw-and-guess.js';
import { hotTakes } from './hot-takes.js';
import { triviaNight } from './trivia-night.js';

const random = (below: number) => (below > 1 ? 1 : 0);
const at = (now: number) => ({ now, random });

describe('the content', () => {
  it('has both languages, four different answers and no repeats', () => {
    for (const { question, answers } of TRIVIA) {
      expect(question.en && question.ar).toBeTruthy();
      expect(answers).toHaveLength(4);
      expect(new Set(answers.map((a) => a.en)).size).toBe(4);
      expect(new Set(answers.map((a) => a.ar)).size).toBe(4);
    }
    expect(new Set(TRIVIA.map((q) => q.question.en)).size).toBe(TRIVIA.length);
    expect(new Set(HOT_TAKES.map((t) => t.en)).size).toBe(HOT_TAKES.length);
    expect(new Set(DRAWING_WORDS.map((w) => w.en)).size).toBe(DRAWING_WORDS.length);
    expect(DRAWING_WORDS.every((w) => w.en && w.ar)).toBe(true);
  });
});

describe('trivia night', () => {
  const start = () => triviaNight.start(3, {}, at(0));
  const answer = (choice: number, round = 0) => ({ game: 'TRIVIA_NIGHT', round, choice }) as const;

  it('gives more to a faster right answer, and nothing to a wrong one', () => {
    const state = start();
    const right = state.questions[0]!.right;
    triviaNight.play(state, 0, answer(right), at(0));
    triviaNight.play(state, 1, answer(right), at(7500));
    expect(triviaNight.view(state, 1, 7500)).toMatchObject({ open: true, right: null, scores: [0, 0, 0] }); // prettier-ignore
    expect(() => triviaNight.play(state, 1, answer(right), at(8000))).toThrow('already_answered');
    triviaNight.play(state, 2, answer((right + 1) % 4), at(9000));
    // Everybody has answered, so the result shows at once.
    expect(triviaNight.view(state, 1, 9000)).toMatchObject({ open: false, right, scores: [1000, 750, 0] }); // prettier-ignore
  });
  it('goes on by itself, whoever looks and however late', () => {
    const state = start();
    triviaNight.advance!(state, 14_999);
    expect(state.round).toBe(0);
    triviaNight.advance!(state, 20_000);
    expect(state).toMatchObject({ round: 1, openedAt: 20_000, closedAt: null });
    triviaNight.play(state, 0, answer(0, 0), at(20_001));
    expect(state.given).toEqual([null, null, null]);
    triviaNight.advance!(state, 60 * 60_000);
    expect(triviaNight.outcome(state)).toMatchObject({ winners: [], scores: [0, 0, 0] });
  });
});

describe('hot takes', () => {
  const start = () => hotTakes.start(3, {}, at(0));
  const say = (agree: boolean, guess: boolean, round = 0) =>
    ({ game: 'HOT_TAKES', round, agree, guess }) as const;

  it('pays for reading the room, not for being with it', () => {
    const state = start();
    hotTakes.play(state, 0, say(true, true), at(0));
    hotTakes.play(state, 1, say(false, true), at(0));
    hotTakes.play(state, 2, say(true, false), at(0));
    expect(state.scores).toEqual([100, 100, 0]);
    expect(hotTakes.view(state, 1, 0).result).toEqual({ agree: 2, disagree: 1, points: 100 });
  });
  it('counts a round once, even when nobody looks for an hour', () => {
    const state = start();
    hotTakes.play(state, 0, say(true, true), at(0));
    hotTakes.advance!(state, 21_000);
    expect(state.scores).toEqual([100, 0, 0]);
    hotTakes.advance!(state, 60 * 60_000);
    expect(hotTakes.outcome(state)).toMatchObject({ winners: [0], scores: [100, 0, 0] });
  });
});

describe('draw and guess', () => {
  const move = (m: object) => ({ game: 'DRAW_AND_GUESS' as const, ...m });
  const started = () => {
    const state = drawAndGuess.start(2, {}, at(0));
    drawAndGuess.play(state, 0, move({ ready: true }), at(0));
    drawAndGuess.play(state, 1, move({ ready: true }), at(0));
    drawAndGuess.play(state, 0, move({ choose: 1 }), at(0));
    return state;
  };

  it('waits for both, then only the one who draws sees the word', () => {
    const state = drawAndGuess.start(2, {}, at(0));
    drawAndGuess.play(state, 0, move({ ready: true }), at(0));
    expect(state.phase).toBe('ready');
    const running = started();
    expect(drawAndGuess.view(running, 0, 0).word).toEqual(running.word);
    expect(drawAndGuess.view(running, 1, 0)).toMatchObject({ word: null, choices: [] });
    expect(() => drawAndGuess.play(running, 0, move({ guess: 'x' }), at(1))).toThrow();
    expect(() => drawAndGuess.play(running, 1, move({ clear: true }), at(1))).toThrow();
  });
  it('takes the word in either language, whatever the spelling around it', () => {
    for (const language of ['en', 'ar'] as const) {
      const state = started();
      drawAndGuess.play(state, 1, move({ guess: 'zzz' }), at(1000));
      expect(state.guesses).toEqual(['zzz']);
      drawAndGuess.play(state, 1, move({ guess: ` ${state.word![language].toUpperCase()}! ` }), at(40_000)); // prettier-ignore
      expect(state).toMatchObject({ solved: true, phase: 'show', scores: [50, 150] });
    }
  });
  it('swaps roles and ends after four rounds', () => {
    const state = started();
    drawAndGuess.play(state, 0, move({ stroke: { colour: 1, width: 1, points: '00ff10ee' } }), at(1)); // prettier-ignore
    drawAndGuess.advance!(state, 86_000);
    expect(state).toMatchObject({ round: 1, phase: 'ready', strokes: [], word: null });
    for (let round = 1; round < 4; round += 1) {
      const now = round * 1_000_000;
      for (const seat of [0, 1]) drawAndGuess.play(state, seat, move({ ready: true }), at(now));
      drawAndGuess.play(state, round % 2, move({ choose: 0 }), at(now));
      expect(drawAndGuess.outcome(state)).toBeNull();
      drawAndGuess.advance!(state, now + 100_000);
    }
    expect(drawAndGuess.outcome(state)).toMatchObject({ winners: [], reason: 'most_points' });
    expect(() => drawAndGuess.view(state, 0, 0)).not.toThrow();
  });
});
