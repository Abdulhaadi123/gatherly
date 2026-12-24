import { describe, expect, it } from 'vitest';
import { chessTime, encodeStroke, LUDO_RING, ludoCell, nextLook, strokePath } from './logic';
import type { Game } from './queries';
import { aimFrom, placeAt, tracksOf } from './replay';

const game = (over: Partial<Game>) => ({ status: 'ACTIVE', changesIn: null, ...over }) as Game;

describe('when to look again', () => {
  it('waits for the clock, and looks now and then without one', () => {
    expect(nextLook(game({ changesIn: 5000 }))).toBe(5150);
    expect(nextLook(game({ changesIn: 0 }))).toBe(400);
    expect(nextLook(game({ changesIn: 300_000 }))).toBe(20_000);
    expect(nextLook(game({}))).toBe(20_000);
    expect(nextLook(game({ status: 'FINISHED' }))).toBe(false);
    expect(nextLook(undefined)).toBe(false);
  });
});

describe('the chess clock', () => {
  it('shows minutes, and tenths at the end', () => {
    expect(chessTime(600_000)).toBe('10:00');
    expect(chessTime(64_200)).toBe('1:05');
    expect(chessTime(9_870)).toBe('9.8');
    expect(chessTime(0)).toBe('0.0');
  });
});

describe('drawings', () => {
  it('survive the way to the server', () => {
    expect(encodeStroke([{ x: 0, y: 0 }, { x: 100, y: 50 }], 100)).toEqual(['0000ff80']); // prettier-ignore
    expect(strokePath('0000ff80')).toBe('M0 0L255 128');
    expect(strokePath('1010')).toBe('M16 16l0.1 0');
  });
  it('are cut into parts that hang together, without repeated points', () => {
    const line = Array.from({ length: 200 }, (_, i) => ({ x: i, y: 0 }));
    const parts = encodeStroke([line[0]!, ...line], 255);
    expect(parts.map((p) => p.length / 4)).toEqual([80, 80, 42]);
    expect(parts[1]!.slice(0, 4)).toBe(parts[0]!.slice(-4));
    expect(encodeStroke([{ x: 5, y: 5 }], 255)).toEqual(['0505']);
  });
});

describe('the ludo board', () => {
  const near = ([a, b]: number[], [c, d]: number[]) =>
    Math.max(Math.abs(a! - c!), Math.abs(b! - d!));
  it('is one ring of 52 different squares, each beside the next', () => {
    expect(new Set(LUDO_RING.map(String)).size).toBe(52);
    LUDO_RING.forEach((cell, i) => expect(near(cell, LUDO_RING[(i + 1) % 52]!)).toBe(1));
  });
  it('leads both players home, and puts them opposite each other', () => {
    for (const seat of [0, 1])
      for (let steps = 1; steps <= 56; steps += 1)
        expect(near(ludoCell(seat, steps - 1, 0), ludoCell(seat, steps, 0))).toBe(1);
    // The second player starts on ring square 26, as the server counts.
    expect(ludoCell(1, 0, 0)).toEqual(LUDO_RING[26]);
    expect(ludoCell(0, 56, 0)).toEqual([8, 7]);
  });
});

describe('the replay of a shot', () => {
  const replay = {
    friction: 10,
    course: [
      [0, 0, 0, 0, 20, 0],
      [0, 1, 15, 0, 0, 10],
      [1, 1, 18, 0, 5, 0],
    ],
    gone: [{ id: 1, at: 1.2 }],
    seconds: 2,
  };
  const [first, second] = tracksOf([{ id: 0, x: 0, y: 0 }, { id: 1, x: 18, y: 0 }], replay); // prettier-ignore

  it('slows down between two changes of course', () => {
    expect(placeAt(first!, 10, 0.5)).toEqual({ x: 8.75, y: 0, visible: true });
    expect(placeAt(first!, 10, 0.999).x).toBeCloseTo(15, 1);
    expect(placeAt(first!, 10, 9)).toEqual({ x: 15, y: 5, visible: true });
  });
  it('waits until it is hit, and disappears when it leaves', () => {
    expect(placeAt(second!, 10, 0.5)).toEqual({ x: 18, y: 0, visible: true });
    expect(placeAt(second!, 10, 1.3).visible).toBe(false);
  });
});

describe('aiming', () => {
  it('goes against the pull, and ignores a mere touch', () => {
    expect(aimFrom(0, 50, 100)).toMatchObject({ dy: -1, power: 0.5 });
    expect(aimFrom(300, 0, 100)).toMatchObject({ dx: -1, power: 1 });
    expect(aimFrom(1, 1, 100)).toBeNull();
  });
});
