import type { ZodType } from 'zod';

/** A place at the table, from 0. The rules never know who sits there. */
export type Seat = number;

/** A whole number from 0 up to, not including, `below`. Real games use the system's secure source. */
export type Random = (below: number) => number;

export interface Moment {
  now: number;
  random: Random;
}

export interface Outcome {
  /** Empty when nobody won. */
  winners: Seat[];
  /** One number per seat; 0 where a game has no score. */
  scores: number[];
  /** Why it ended, for the words on the last screen: `checkmate`, `time`, `resigned` ... */
  reason: string;
}

/** A move the rules do not allow. The code goes to the app, which has the words for it. */
export class IllegalMove extends Error {
  constructor(readonly code: string) {
    super(code);
  }
}

/**
 * The rules of one game: plain functions over plain JSON, with no database, clock or network, so
 * every game is tested by simply playing it. `play` and `advance` change the state they are given.
 */
export interface GameRules<State, Move, Options, View> {
  readonly seats: { min: number; max: number };
  readonly options: ZodType<Options>;
  start(seats: number, options: Options, at: Moment): State;
  play(state: State, seat: Seat, move: Move, at: Moment): void;
  /** Lets time pass: a flag that fell, a question that closed. */
  advance?(state: State, now: number): void;
  /** When `advance` next has something to do, so that the app knows when to look again. */
  nextAt?(state: State): number | null;
  /** Who is expected to do something now. */
  active(state: State): Seat[];
  outcome(state: State): Outcome | null;
  /** What this seat may see. Hidden cards, words and answers never leave the server. */
  view(state: State, seat: Seat, now: number): View;
}

export const other = (seat: Seat): Seat => 1 - seat;

/** The usual end of a duel. */
export const won = (seat: Seat, reason: string, scores: number[] = [0, 0]): Outcome => ({
  winners: [seat],
  scores,
  reason,
});
export const drawn = (reason: string, scores: number[] = [0, 0]): Outcome => ({
  winners: [],
  scores,
  reason,
});

/** The higher score wins; equal scores are a draw. */
export function byScore(scores: number[], reason: string): Outcome {
  const best = Math.max(...scores);
  const winners = scores.flatMap((score, seat) => (score === best ? [seat] : []));
  return { winners: winners.length === scores.length ? [] : winners, scores, reason };
}

export function shuffle<T>(items: readonly T[], random: Random): T[] {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i -= 1) {
    const j = random(i + 1);
    [result[i], result[j]] = [result[j]!, result[i]!];
  }
  return result;
}
