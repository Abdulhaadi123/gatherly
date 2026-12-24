import { z } from 'zod';
import { GameType } from '../../generated/prisma/enums.js';
import { userSummarySchema } from '../directory/user-summary.service.js';

const count = z.number().int();

/** The city's numbers for one week. */
export const recapNumbersSchema = z.object({
  newMembers: count,
  events: count,
  guests: count,
  posts: count,
  plans: count,
  games: count,
});
export type RecapNumbers = z.infer<typeof recapNumbersSchema>;

export const recapSchema = z.object({
  city: z.string(),
  /** Monday and Sunday, as dates. */
  weekStart: z.iso.date(),
  weekEnd: z.iso.date(),
  numbers: recapNumbersSchema,
  /** Up to three, the busiest first. People can ask not to be named. */
  mostActive: z.array(userSummarySchema),
  champions: z.array(z.object({ type: z.enum(GameType), wins: count, user: userSummarySchema })),
  /** My own week, for my eyes only. */
  mine: z.object({
    events: count,
    connections: count,
    gamesWon: count,
    messages: count,
    /** Who I wrote with most. */
    closest: z.object({ user: userSummarySchema, messages: count }).nullable(),
  }),
});
export type Recap = z.infer<typeof recapSchema>;

export const latestRecapSchema = z.object({
  /** Null until the first Monday after a city opened. */
  recap: recapSchema.nullable(),
});
