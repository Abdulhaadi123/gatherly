import { bullseye } from './bullseye.js';
import { connectFour } from './connect-four.js';
import { around, dotsAndBoxes, LINES, SIDE } from './dots-and-boxes.js';
import { hangman } from './hangman.js';
import { knockout } from './knockout.js';
import { HOME, ludo, square } from './ludo.js';
import { pool } from './pool.js';
import { FREE, LAYOUT, sequence } from './sequence.js';
import type { GameRules, Moment } from './rules.js';
import { BLANK, PREMIUM, SIZE, wordTiles } from './word-tiles.js';
import { isWord } from './words.js';

/** Dice that fall the same way in every run. */
function dice(seed = 1): (below: number) => number {
  let n = seed;
  return (below) => {
    n = (n * 48271) % 2147483647;
    return n % below;
  };
}
const fixed = (...values: number[]) => {
  let i = 0;
  return () => values[i++ % values.length]!;
};
const at = (random = dice()): Moment => ({ now: 0, random });

/** Plays with whatever `choose` picks until the game says it is over. */
function finish<S, M, O, V>(
  rules: GameRules<S, M, O, V>,
  state: S,
  choose: (view: V, seat: number, random: (n: number) => number) => M,
  random = dice(),
  limit = 3000,
) {
  for (let i = 0; i < limit; i += 1) {
    const end = rules.outcome(state);
    if (end) return end;
    const seat = rules.active(state)[0]!;
    rules.play(state, seat, choose(rules.view(state, seat, 0), seat, random), { now: 0, random });
  }
  throw new Error('This game never ends');
}

describe('four in a row', () => {
  const game = (columns: number[]) => {
    const state = connectFour.start(2, {}, at(fixed(0)));
    columns.forEach((column, i) =>
      connectFour.play(state, i % 2, { game: 'CONNECT_FOUR', column }, at()),
    );
    return state;
  };
  it('is won upright, flat and both ways across', () => {
    expect(connectFour.outcome(game([0, 1, 0, 1, 0, 1, 0]))?.winners).toEqual([0]);
    expect(connectFour.outcome(game([0, 0, 1, 1, 2, 2, 3]))?.winners).toEqual([0]);
    expect(connectFour.outcome(game([0, 1, 1, 2, 2, 3, 2, 3, 3, 6, 3]))?.winners).toEqual([0]);
    expect(connectFour.outcome(game([6, 5, 5, 4, 4, 3, 4, 3, 3, 0, 3]))?.winners).toEqual([0]);
  });
  it('does not join a line around the edge of the board', () => {
    expect(connectFour.outcome(game([5, 0, 6, 1, 0, 2, 1]))).toBeNull();
  });
  it('refuses a full column and the wrong turn', () => {
    const state = game([0, 0, 0, 0, 0, 0]);
    const move = { game: 'CONNECT_FOUR', column: 0 } as const;
    expect(() => connectFour.play(state, 0, move, at())).toThrow('column_full');
    expect(() => connectFour.play(state, 1, { ...move, column: 1 }, at())).toThrow('not_your_turn');
  });
});

describe('dots and boxes', () => {
  it('gives the box and another turn to whoever closes it', () => {
    const state = dotsAndBoxes.start(2, {}, at(fixed(0)));
    const [a, b, c, d] = around(6);
    [a, b, c, d].forEach((line, i) =>
      dotsAndBoxes.play(state, i % 2, { game: 'DOTS_AND_BOXES', line }, at()),
    );
    expect(state.boxes[6]).toBe(1);
    expect(state.turn).toBe(1);
    expect(() => dotsAndBoxes.play(state, 1, { game: 'DOTS_AND_BOXES', line: a }, at())).toThrow(
      'line_taken',
    );
  });
  it('always ends with a winner, and the boxes add up', () => {
    const state = dotsAndBoxes.start(2, {}, at());
    let line = -1;
    const end = finish(dotsAndBoxes, state, () => ({ game: 'DOTS_AND_BOXES', line: (line += 1) }));
    expect(line).toBe(LINES - 1);
    expect(end.winners).toHaveLength(1);
    expect(end.scores[0]! + end.scores[1]!).toBe(SIDE * SIDE);
  });
});

describe('hangman', () => {
  const start = (first = 'CLOUD', second = 'RIVER') => {
    const state = hangman.start(2, {}, at());
    hangman.play(state, 0, { game: 'HANGMAN', word: first }, at());
    hangman.play(state, 1, { game: 'HANGMAN', word: second }, at());
    return state;
  };
  const guess = (state: ReturnType<typeof start>, seat: number, letters: string) =>
    [...letters].forEach((letter) => hangman.play(state, seat, { game: 'HANGMAN', letter }, at()));

  it('only takes real words', () => {
    const state = hangman.start(2, {}, at());
    expect(() => hangman.play(state, 0, { game: 'HANGMAN', word: 'XQZPT' }, at())).toThrow(
      'not_a_word',
    );
  });
  it('never shows the word before the guessing is over', () => {
    const state = start();
    guess(state, 0, 'R');
    const view = hangman.view(state, 0, 0);
    expect(view.mine?.letters).toEqual(['R', null, null, null, 'R']);
    expect(JSON.stringify(view)).not.toContain('RIVER');
  });
  it('is won with fewer mistakes, and lost by whoever runs out of lives', () => {
    const state = start();
    guess(state, 0, 'RIVE');
    expect(hangman.outcome(state)).toBeNull();
    guess(state, 1, 'XCLOUD');
    expect(hangman.outcome(state)?.winners).toEqual([0]);

    const hanged = start();
    guess(hanged, 0, 'ABCDFG');
    guess(hanged, 1, 'ZCLOUD');
    expect(hangman.outcome(hanged)?.winners).toEqual([1]);
    expect(hangman.view(hanged, 0, 0).mine?.letters.join('')).toBe('RIVER');
  });
});

describe('ludo', () => {
  it('needs a six to leave the yard, and rolls again after one', () => {
    const state = ludo.start(2, {}, at(fixed(0)));
    ludo.play(state, 0, { game: 'LUDO' }, at(fixed(2)));
    expect(state.turn).toBe(1);
    ludo.play(state, 1, { game: 'LUDO' }, at(fixed(5)));
    expect(ludo.view(state, 1, 0).movable).toEqual([0, 1, 2, 3]);
    ludo.play(state, 1, { game: 'LUDO', token: 2 }, at());
    expect(state.tokens[1]).toEqual([-1, -1, 0, -1]);
    expect(state.turn).toBe(1);
  });
  it('sends a single token home, but not from a safe square', () => {
    const state = ludo.start(2, {}, at(fixed(0)));
    state.tokens = [[1, -1, -1, -1], [30, 30, -1, -1]]; // prettier-ignore
    state.tokens[1] = [30, -1, -1, -1];
    expect(square(1, 30)).toBe(4);
    ludo.play(state, 0, { game: 'LUDO' }, at(fixed(2)));
    ludo.play(state, 0, { game: 'LUDO', token: 0 }, at());
    expect(state.tokens[1][0]).toBe(-1);
    expect(state.last?.captured).toBe(true);
    expect(state.turn).toBe(0);
    state.tokens = [[4, -1, -1, -1], [34, -1, -1, -1]]; // prettier-ignore
    ludo.play(state, 0, { game: 'LUDO' }, at(fixed(3)));
    ludo.play(state, 0, { game: 'LUDO', token: 0 }, at());
    expect(square(1, 34)).toBe(8);
    expect(state.tokens[1][0]).toBe(34);
  });
  it('comes home only with the exact number', () => {
    const state = ludo.start(2, {}, at(fixed(0)));
    state.tokens[0] = [HOME - 2, -1, -1, -1];
    ludo.play(state, 0, { game: 'LUDO' }, at(fixed(2)));
    expect(state.turn).toBe(1);
  });
  it('ends when somebody has all four at home', () => {
    const state = ludo.start(2, {}, at());
    const end = finish(ludo, state, (view, _seat, random) => ({
      game: 'LUDO' as const,
      token: view.die === null ? undefined : view.movable[random(view.movable.length)],
    }));
    expect(end.winners).toHaveLength(1);
    expect(Math.max(...end.scores)).toBe(4);
  });
});

describe('five in a row with cards', () => {
  it('shows every card twice and four free corners', () => {
    const count = new Map<string, number>();
    for (const card of LAYOUT) count.set(card, (count.get(card) ?? 0) + 1);
    expect(count.get(FREE)).toBe(4);
    count.delete(FREE);
    expect(count.size).toBe(48);
    expect([...count.values()].every((n) => n === 2)).toBe(true);
  });
  it('counts a corner as own, and lets two rows share one chip only', () => {
    const state = sequence.start(2, {}, at(fixed(0)));
    state.turn = 0;
    for (const cell of [1, 2, 3]) state.chips[cell] = 0;
    state.hands[0][0] = 'JD';
    sequence.play(state, 0, { game: 'SEQUENCE', card: 'JD', cell: 4 }, at());
    expect(state.rows).toEqual([{ seat: 0, cells: [0, 1, 2, 3, 4] }]);
    state.turn = 0;
    state.hands[0][0] = 'JD';
    sequence.play(state, 0, { game: 'SEQUENCE', card: 'JD', cell: 5 }, at());
    expect(state.rows).toHaveLength(1);
  });
  it('cannot take a chip out of a finished row', () => {
    const state = sequence.start(2, {}, at(fixed(0)));
    state.rows = [{ seat: 1, cells: [1, 2, 3, 4, 5] }];
    state.chips.fill(1, 1, 7);
    state.turn = 0;
    state.hands[0][0] = 'JS';
    expect(sequence.view(state, 0, 0).hand[0]!.cells).toEqual([6]);
  });
  it('never shows the other hand', () => {
    const state = sequence.start(2, {}, at());
    expect(sequence.view(state, 0, 0).hand.map((h) => h.card)).toEqual(state.hands[0]);
  });
  it('can always be played to the end', () => {
    for (const seed of [1, 2, 3]) {
      const random = dice(seed);
      const state = sequence.start(2, {}, at(random));
      const end = finish(
        sequence,
        state,
        (view) => {
          const useful = view.hand.filter((h) => h.cells.length > 0);
          if (useful.length === 0) return { game: 'SEQUENCE', card: view.hand[0]!.card };
          const { card, cells } = useful[random(useful.length)]!;
          return { game: 'SEQUENCE', card, cell: cells[random(cells.length)] };
        },
        random,
      );
      expect(end.reason).toMatch(/two_rows|board_full/);
      expect(state.hands.map((h) => h.length)).toEqual([7, 7]);
    }
  });
});

describe('word tiles', () => {
  const centre = (SIZE * SIZE - 1) / 2;
  const tiles = (word: string, from: number, step = 1, skip: number[] = []) =>
    [...word].flatMap((letter, i) =>
      skip.includes(i) ? [] : [{ cell: from + i * step, letter, blank: false }],
    );
  const start = (mine: string) => {
    const state = wordTiles.start(2, {}, at());
    state.turn = 0;
    state.racks[0] = [...mine];
    return state;
  };

  it('has a board that is the same from every side', () => {
    expect(PREMIUM).toHaveLength(SIZE * SIZE);
    expect([...PREMIUM].reverse().join('')).toBe(PREMIUM);
  });
  it('knows its words', () => {
    expect(isWord('HOUSE') && isWord('aa') && isWord('zzz')).toBe(true);
    expect(isWord('HOUSEX') || isWord('') || isWord('qqqq')).toBe(false);
  });
  it('starts in the centre and counts the premium squares', () => {
    const state = start('CATSXYZ');
    const move = (from: number) => ({ game: 'SCRABBLE', place: tiles('CAT', from) }) as const;
    expect(() => wordTiles.play(state, 0, move(0), at())).toThrow('start_in_centre');
    wordTiles.play(state, 0, move(centre), at());
    // C3 + A1 + T1, and the centre doubles the word.
    expect(state.scores[0]).toBe(10);
    expect(state.racks[0]).toHaveLength(7);
  });
  it('joins what is on the board and checks every word it makes', () => {
    const state = start('CATXXXX');
    wordTiles.play(state, 0, { game: 'SCRABBLE', place: tiles('CAT', centre) }, at());
    state.racks[1] = [...'SXOOOOO'];
    expect(() =>
      wordTiles.play(state, 1, { game: 'SCRABBLE', place: tiles('X', centre + 3) }, at()),
    ).toThrow('not_a_word');
    expect(() =>
      wordTiles.play(state, 1, { game: 'SCRABBLE', place: tiles('SO', 0) }, at()),
    ).toThrow('not_connected');
    wordTiles.play(state, 1, { game: 'SCRABBLE', place: tiles('S', centre + 3) }, at());
    expect(state.last).toMatchObject({ words: ['CATS'], seat: 1 });
  });
  it('refuses tiles that are not on the rack, a gap and a bent line', () => {
    const state = start('CATOOOO');
    const refuse = (place: ReturnType<typeof tiles>, code: string) =>
      expect(() => wordTiles.play(state, 0, { game: 'SCRABBLE', place }, at())).toThrow(code);
    refuse(tiles('DOG', centre), 'not_your_tile');
    refuse(tiles('COAT', centre, 1, [1]), 'gap_in_word');
    refuse([...tiles('CA', centre), ...tiles('T', centre + SIZE + 1)], 'one_line');
  });
  it('gives a blank the letter wanted, for no points', () => {
    const state = start(`${BLANK}ATOOOO`);
    const place = tiles('CAT', centre).map((t, i) => ({ ...t, blank: i === 0 }));
    wordTiles.play(state, 0, { game: 'SCRABBLE', place }, at());
    expect(state.scores[0]).toBe(4);
  });
  it('is called off after four turns without a word, and counts what is left in hand', () => {
    const state = start('QZAAAAA');
    for (let i = 0; i < 4; i += 1)
      wordTiles.play(state, i % 2, { game: 'SCRABBLE', pass: true }, at());
    expect(state.scores[0]).toBe(-25);
    expect(wordTiles.outcome(state)?.winners).toEqual([1]);
  });
});

describe('the games with pucks and balls', () => {
  it('racks fifteen balls and keeps the first shot behind the line', () => {
    const state = pool.start(2, {}, at(fixed(0)));
    expect(state.balls).toHaveLength(16);
    expect(new Set(state.balls.map((b) => b.id)).size).toBe(16);
    const shot = { game: 'EIGHT_BALL_POOL', dx: 0, dy: -1, power: 1 } as const;
    expect(() => pool.play(state, 0, { ...shot, cue: { x: 25, y: 60 } }, at())).toThrow(
      'cue_place',
    );
    pool.play(state, 0, { ...shot, cue: { x: 25, y: 80 } }, at());
    expect(state.last!.replay.course.length).toBeGreaterThan(16);
    expect(state.last!.foul === null || state.last!.foul === 'cue_potted').toBe(true);
    for (const b of state.balls) {
      expect(b.x).toBeGreaterThan(0);
      expect(b.x).toBeLessThan(50);
    }
  });
  it('gives the ball in hand after a shot that hits nothing', () => {
    const state = pool.start(2, {}, at(fixed(0)));
    pool.play(state, 0, { game: 'EIGHT_BALL_POOL', dx: 0, dy: 1, power: 0.05 }, at());
    expect(state).toMatchObject({ turn: 1, inHand: true });
    expect(state.last!.foul).toBe('nothing_hit');
  });
  it('pots a straight ball, names the groups and lets the player go on', () => {
    const state = pool.start(2, {}, at(fixed(0)));
    Object.assign(state, { opened: true, inHand: false, turn: 0 });
    state.balls = [{ id: 0, x: 25, y: 25 }, { id: 3, x: 15, y: 15 }, { id: 8, x: 40, y: 80 }, { id: 9, x: 40, y: 60 }]; // prettier-ignore
    pool.play(state, 0, { game: 'EIGHT_BALL_POOL', dx: -1, dy: -1, power: 0.35 }, at());
    expect(state.last!.potted).toEqual([3]);
    expect(pool.view(state, 0, 0).groups).toEqual(['solid', 'stripe']);
    expect(state.turn).toBe(0);
    // With the solids gone the black one wins; potted too early it would have lost.
    state.balls = [{ id: 0, x: 25, y: 25 }, { id: 8, x: 15, y: 15 }, { id: 9, x: 40, y: 60 }]; // prettier-ignore
    const early = structuredClone(state);
    early.balls.push({ id: 5, x: 40, y: 90 });
    const shot = { game: 'EIGHT_BALL_POOL', dx: -1, dy: -1, power: 0.35 } as const;
    pool.play(state, 0, shot, at());
    expect(pool.outcome(state)).toMatchObject({ winners: [0], reason: 'eight_potted' });
    pool.play(early, 0, shot, at());
    expect(pool.outcome(early)).toMatchObject({ winners: [1], reason: 'eight_too_early' });
  });
  it('bullseye: eight throws, the middle is worth most', () => {
    const state = bullseye.start(2, {}, at(fixed(0)));
    // The strength that stops on the target: v² = 2 x friction x distance.
    const power = Math.sqrt(2 * 60 * 68) / 150;
    bullseye.play(state, 0, { game: 'BULLSEYE', x: 25, dx: 0, dy: -1, power }, at());
    expect(bullseye.view(state, 0, 0).scores).toEqual([10, 0]);
    const end = finish(bullseye, state, (_view, seat, random) => ({
      game: 'BULLSEYE',
      x: 10 + random(30),
      dx: 0,
      dy: -1,
      power: seat === 0 ? 0.4 : 1,
    }));
    expect(end.reason).toBe('most_points');
    expect(bullseye.view(state, 0, 0).left).toEqual([0, 0]);
  });
  it('knockout: both plan in secret, then everything moves at once', () => {
    const state = knockout.start(2, {}, at());
    const out = (seat: number, dy: number) => ({
      game: 'KNOCKOUT' as const,
      flicks: state.pucks
        .filter((p) => p.id % 2 === seat)
        .map((p) => ({ puck: p.id, dx: 0, dy, power: 1 })),
    });
    knockout.play(state, 0, out(0, 1), at());
    expect(knockout.view(state, 1, 0)).toMatchObject({ ready: [true, false], last: null });
    expect(() => knockout.play(state, 0, out(0, 1), at())).toThrow('not_your_turn');
    knockout.play(state, 1, { game: 'KNOCKOUT', flicks: [] }, at());
    // Seat 0 flicked every puck over the edge.
    expect(knockout.outcome(state)).toMatchObject({ winners: [1], reason: 'last_standing' });
  });
  it('knockout ends by itself when nobody dares', () => {
    const state = knockout.start(2, {}, at());
    const end = finish(knockout, state, () => ({ game: 'KNOCKOUT' as const, flicks: [] }));
    expect(['most_left', 'all_out', 'last_standing']).toContain(end.reason);
  });
});
