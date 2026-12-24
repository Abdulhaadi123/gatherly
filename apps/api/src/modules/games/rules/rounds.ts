/**
 * The clock of a group game: every round is open for a while, then its result is shown, then the
 * next one opens. Everything follows from when the round opened, so no server has to keep a timer
 * and any of them can answer.
 */
export interface Rounds {
  round: number;
  openedAt: number;
  /** When answers stopped; null while the round is open. */
  closedAt: number | null;
}

export interface Pace {
  rounds: number;
  openMs: number;
  showMs: number;
}

export const isOver = (r: Rounds, pace: Pace): boolean => r.round >= pace.rounds;
export const isOpen = (r: Rounds, pace: Pace): boolean => !isOver(r, pace) && r.closedAt === null;

interface Changes {
  onClose?: () => void;
  /** A new round begins: forget what was answered in the last one. */
  onOpen: () => void;
}

export function advanceRounds(
  r: Rounds,
  pace: Pace,
  now: number,
  { onClose, onOpen }: Changes,
): void {
  while (!isOver(r, pace)) {
    if (r.closedAt === null) {
      const at = r.openedAt + pace.openMs;
      if (now < at) return;
      r.closedAt = at;
      onClose?.();
    }
    const next = r.closedAt + pace.showMs;
    if (now < next) return;
    r.round += 1;
    r.openedAt = next;
    r.closedAt = null;
    onOpen();
  }
}

export const nextChange = (r: Rounds, pace: Pace): number | null =>
  isOver(r, pace)
    ? null
    : r.closedAt === null
      ? r.openedAt + pace.openMs
      : r.closedAt + pace.showMs;
