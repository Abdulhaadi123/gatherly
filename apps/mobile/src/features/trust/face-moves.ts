export type FaceMove = 'front' | 'left' | 'right';

/** Time to read a prompt and follow it; five of them make the ten seconds the screen promises. */
export const MOVE_MS = 1900;

interface Stage<T> {
  /** Shows what to do for the move at this place. */
  prompt: (at: number) => void;
  wait: (ms: number) => Promise<void>;
  shoot: () => Promise<T>;
  /** The person left or gave up. */
  stopped: () => boolean;
}

/** Goes through the prompts and takes one picture at the end of each. Null when it was stopped. */
export async function followMoves<T>(
  moves: readonly FaceMove[],
  stage: Stage<T>,
): Promise<T[] | null> {
  const pictures: T[] = [];
  for (let at = 0; at < moves.length; at++) {
    if (stage.stopped()) return null;
    stage.prompt(at);
    await stage.wait(MOVE_MS);
    if (stage.stopped()) return null;
    pictures.push(await stage.shoot());
  }
  return stage.stopped() ? null : pictures;
}
