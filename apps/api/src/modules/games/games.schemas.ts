import { z } from 'zod';
import { GameResult, GameStatus, GameType } from '../../generated/prisma/enums.js';
import { userSummarySchema } from '../directory/user-summary.service.js';
import { moveSchema, viewSchema } from './rules/registry.js';

export const LEADERS = 5;

export const challengeSchema = z.object({
  type: z.enum(GameType),
  /** Chess only: 5 minutes with 5 seconds a move, or 10 minutes. */
  clock: z.enum(['blitz', 'rapid']).optional(),
});
export type ChallengeInput = z.infer<typeof challengeSchema>;

export const currentGameSchema = z.object({ gameId: z.uuid().nullable() });

export const playSchema = z.object({ move: moveSchema });

export const gameSchema = z.object({
  id: z.uuid(),
  conversationId: z.uuid(),
  /** Goes up with every change; the `game` signal carries it too. */
  version: z.number().int(),
  type: z.enum(GameType),
  status: z.enum(GameStatus),
  createdById: z.uuid(),
  clock: z.string().nullable(),
  players: z.array(
    z.object({
      seat: z.number().int(),
      user: userSummarySchema,
      result: z.enum(GameResult).nullable(),
      score: z.number().int(),
    }),
  ),
  /** Where I sit; null when I only look at an open challenge. */
  mySeat: z.number().int().nullable(),
  /** Seats that are expected to do something now. */
  active: z.array(z.number().int()),
  /** What I may see of the board. Null until the game has started. */
  view: viewSchema.nullable(),
  outcome: z
    .object({
      winners: z.array(z.number().int()),
      scores: z.array(z.number().int()),
      reason: z.string(),
    })
    .nullable(),
  /** Milliseconds until something changes by itself (a clock, a question). */
  changesIn: z.number().int().nullable(),
  minPlayers: z.number().int(),
  maxPlayers: z.number().int(),
});
export type GameResponse = z.infer<typeof gameSchema>;

export const leaderboardQuerySchema = z.object({ type: z.enum(GameType) });
export const leaderboardSchema = z.object({
  items: z.array(
    z.object({ rank: z.number().int(), user: userSummarySchema, score: z.number().int() }),
  ),
  /** What `score` counts: games won, or points in the games a whole chat plays. */
  unit: z.enum(['wins', 'points']),
});
