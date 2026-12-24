import { describe, expect, it } from 'vitest';
import type { Face } from '../../infrastructure/faces/face-reader.js';
import { type FaceMove, judgeFaces, newMoves } from './face-rules.js';

const face = (who: number, turn = 0, size = 0.4): Face => ({ descriptor: [who, 0], turn, size });
const MOVES: FaceMove[] = ['front', 'left', 'right', 'left', 'front'];
/** Somebody who does what is asked; `lean` is how they hold the phone. */
const visit = (who: number, { lean = 0, mirrored = false } = {}): Face[][] =>
  MOVES.map((move) => {
    const turn = move === 'front' ? 0 : move === 'left' ? 0.3 : -0.3;
    return [face(who, lean + (mirrored ? -turn : turn))];
  });

describe('the prompts of a face check', () => {
  it('always begin and end straight ahead and turn both ways', () => {
    const seen = new Set<string>();
    for (let at = 0; at < 300; at++) {
      const moves = newMoves();
      expect([moves.length, moves[0], moves[4]]).toEqual([5, 'front', 'front']);
      const turns = moves.slice(1, 4);
      expect(new Set(turns)).toEqual(new Set(['left', 'right']));
      seen.add(turns.join());
    }
    expect(seen.size).toBe(6);
  });

  it('hold at the edges of chance', () => {
    expect(newMoves(() => 0)).toEqual(['front', 'right', 'left', 'left', 'front']);
    expect(newMoves(() => 0.999999)).toEqual(['front', 'right', 'right', 'left', 'front']);
  });
});

describe('comparing faces', () => {
  it('says yes to the person in the photo, however they hold the phone', () => {
    expect(judgeFaces(MOVES, visit(1.2), [face(1)])).toMatchObject({ result: 'same' });
    expect(judgeFaces(MOVES, visit(1, { lean: 0.1 }), [face(1)])).toMatchObject({ result: 'same' });
  });

  it('never says no by itself: other faces go to a person', () => {
    const verdict = judgeFaces(MOVES, visit(1.55), [face(1)]);
    expect(verdict.result).toBe('unsure');
    expect(judgeFaces(MOVES, visit(9), [face(1)])).toEqual({ result: 'unsure', distance: 8 });
  });

  it('a photo without a face, or with a friend in it, goes to a person', () => {
    expect(judgeFaces(MOVES, visit(1), [])).toEqual({ result: 'unsure', distance: null });
    expect(judgeFaces(MOVES, visit(1), [face(1), face(2)])).toMatchObject({ result: 'unsure' });
    // Somebody small in the background does not matter.
    expect(judgeFaces(MOVES, visit(1), [face(1), face(2, 0, 0.1)])).toMatchObject({
      result: 'same',
    });
  });

  it('two people taking turns are not one', () => {
    const frames = visit(1);
    frames[2] = [face(5, -0.3)];
    expect(judgeFaces(MOVES, frames, [face(1)]).result).toBe('unsure');
  });

  it('a camera that mirrors goes to a person', () => {
    expect(judgeFaces(MOVES, visit(1, { mirrored: true }), [face(1)]).result).toBe('unsure');
  });

  it('asks for another try when nobody, too many or a still face is seen', () => {
    const again = (frames: Face[][]) => judgeFaces(MOVES, frames, [face(1)]);
    const with2 = (frame: Face[]) => visit(1).map((old, at) => (at === 2 ? frame : old));
    expect(again(with2([]))).toEqual({ result: 'again', problem: 'NO_FACE' });
    expect(again(with2([face(1, -0.3, 0.1)]))).toEqual({ result: 'again', problem: 'NO_FACE' });
    expect(again(visit(1).slice(1))).toEqual({ result: 'again', problem: 'NO_FACE' });
    expect(again(with2([face(1, -0.3), face(2)]))).toEqual({
      result: 'again',
      problem: 'MANY_FACES',
    });
    // A picture held in front of the camera does not turn.
    expect(again(MOVES.map(() => [face(1)]))).toEqual({ result: 'again', problem: 'MOVES_MISSED' });
    expect(again(with2([face(1, 0.3)]))).toEqual({ result: 'again', problem: 'MOVES_MISSED' });
    expect(again(visit(1, { lean: 0.4 }))).toEqual({ result: 'again', problem: 'MOVES_MISSED' });
  });
});
