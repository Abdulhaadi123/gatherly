import { describe, expect, it, vi } from 'vitest';
import { type FaceMove, followMoves } from './face-moves';

const MOVES: FaceMove[] = ['front', 'left', 'right', 'left', 'front'];

function stage(stopAfter = Infinity) {
  const log: string[] = [];
  let shots = 0;
  return {
    log,
    prompt: (at: number) => log.push(MOVES[at]!),
    wait: vi.fn(async () => undefined),
    shoot: async () => {
      log.push('*');
      return ++shots;
    },
    stopped: () => shots >= stopAfter,
  };
}

describe('followMoves', () => {
  it('takes one picture after each prompt, in order', async () => {
    const on = stage();
    expect(await followMoves(MOVES, on)).toEqual([1, 2, 3, 4, 5]);
    expect(on.log).toEqual(['front', '*', 'left', '*', 'right', '*', 'left', '*', 'front', '*']);
    expect(on.wait).toHaveBeenCalledTimes(5);
  });

  it('stops where the person leaves, and hands nothing over', async () => {
    const on = stage(2);
    expect(await followMoves(MOVES, on)).toBeNull();
    expect(on.log).toEqual(['front', '*', 'left', '*']);
  });
});
