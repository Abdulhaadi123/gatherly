import { z } from 'zod';

/** The shortcuts of the search screen. Each feature decides what a topic means for its own things. */
export const searchTopicSchema = z.enum(['coffee', 'boardGames', 'art', 'sports']);
export type SearchTopic = z.infer<typeof searchTopicSchema>;
