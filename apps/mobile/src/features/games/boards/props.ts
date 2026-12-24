import { useEffect, useState } from 'react';
import type { Game, GameMove, GameView, ViewOf } from '../queries';

/** What every board gets. It draws what the server sent and says what its player wants to do. */
export interface BoardProps<T extends GameView['game']> {
  game: Game;
  view: ViewOf<T>;
  seat: number;
  /** Something is expected from me, and nothing of mine is still on its way. */
  myTurn: boolean;
  /** Room for the board, in points. */
  width: number;
  height: number;
  /** When this view arrived; its clocks count from here. */
  seenAt: number;
  play: (move: GameMove) => void;
}

/** What is left of a time the server sent, counted down on this phone. */
export function useCountdown(ms: number | null, seenAt: number, running = true): number {
  const [now, setNow] = useState(() => Date.now());
  const on = running && ms !== null;
  useEffect(() => {
    if (!on) return;
    const timer = setInterval(() => setNow(Date.now()), 200);
    return () => clearInterval(timer);
  }, [on]);
  if (ms === null) return 0;
  return on ? Math.max(0, ms - Math.max(0, now - seenAt)) : ms;
}
