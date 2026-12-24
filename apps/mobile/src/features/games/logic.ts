import type { Game } from './queries';

/**
 * When to look at a game again without a signal: just after its clock runs out (a question closes,
 * thinking time ends), and now and then in between in case a signal got lost.
 */
export function nextLook(game: Game | undefined): number | false {
  if (!game || game.status === 'FINISHED' || game.status === 'CANCELLED') return false;
  const quiet = 20_000;
  if (game.changesIn === null) return quiet;
  return Math.min(quiet, Math.max(400, game.changesIn + 150));
}

export const firstName = (name: string) => name.trim().split(/\s+/)[0] ?? name;

/** The person on the other side of a duel; null while nobody has accepted. */
export const rivalOf = (game: Game) => game.players.find((p) => p.seat !== game.mySeat) ?? null;

/** 65000 becomes 1:05. Under ten seconds a player wants to see tenths. */
export function chessTime(ms: number): string {
  if (ms < 10_000) return (Math.floor(ms / 100) / 10).toFixed(1);
  const seconds = Math.ceil(ms / 1000);
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}

// ── Drawings ────────────────────────────────────────────────────────────────────────
const MAX_POINTS = 80;
const hex = (n: number) =>
  Math.min(255, Math.max(0, Math.round(n)))
    .toString(16)
    .padStart(2, '0');

/**
 * A line drawn on a square of `size`, as the server wants it: xxyy in hexadecimal per point. A long
 * line becomes several, each starting where the last one ended.
 */
export function encodeStroke(points: { x: number; y: number }[], size: number): string[] {
  const all = points.map(({ x, y }) => hex((x / size) * 255) + hex((y / size) * 255));
  const kept = all.filter((p, i) => p !== all[i - 1]);
  const parts: string[] = [];
  for (let from = 0; from < kept.length; from += MAX_POINTS - 1) {
    const part = kept.slice(from, from + MAX_POINTS);
    // The one point left over is already the end of the part before.
    if (part.length > 1 || from === 0) parts.push(part.join(''));
  }
  return parts;
}

/** The same line as an SVG path on a 255 x 255 square. A single point becomes a dot. */
export function strokePath(points: string): string {
  const at = (i: number) => parseInt(points.slice(i, i + 2), 16);
  let d = `M${at(0)} ${at(2)}`;
  if (points.length === 4) return `${d}l0.1 0`;
  for (let i = 4; i < points.length; i += 4) d += `L${at(i)} ${at(i + 2)}`;
  return d;
}

// ── Ludo ────────────────────────────────────────────────────────────────────────────
type Cell = [row: number, column: number];

/** The 52 squares of the ring on a 15 x 15 board, from the first player's start square. */
export const LUDO_RING: Cell[] = (() => {
  const arm: Cell[] = [
    [13, 6], [12, 6], [11, 6], [10, 6], [9, 6],
    [8, 5], [8, 4], [8, 3], [8, 2], [8, 1], [8, 0],
    [7, 0], [6, 0],
  ]; // prettier-ignore
  const turn = ([r, c]: Cell): Cell => [c, 14 - r];
  const ring: Cell[] = [];
  let part = arm;
  for (let quarter = 0; quarter < 4; quarter += 1) {
    ring.push(...part);
    part = part.map(turn);
  }
  return ring;
})();
const RING_END = 50;
/** Where the four tokens wait, for the first player: the lower left corner. */
const YARD: Cell[] = [[10.5, 1.5], [10.5, 3.5], [12.5, 1.5], [12.5, 3.5]]; // prettier-ignore

/** Where a token stands. The second player's side is the same board turned half round. */
export function ludoCell(seat: number, steps: number, token: number): Cell {
  const cell: Cell =
    steps < 0
      ? YARD[token]!
      : steps <= RING_END
        ? LUDO_RING[steps]!
        : [13 - (steps - RING_END - 1), 7];
  return seat === 0 ? cell : [14 - cell[0], 14 - cell[1]];
}
