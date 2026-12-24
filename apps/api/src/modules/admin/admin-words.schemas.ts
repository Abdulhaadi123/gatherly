import { z } from 'zod';

/** A word, the beginning of one with a star ("idiot*"), or several in a row. */
export const blockedWordsSchema = z.object({
  words: z.array(z.string().trim().min(2).max(60)).max(1000),
});
