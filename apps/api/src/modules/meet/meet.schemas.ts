import { z } from 'zod';
import { cursorQuerySchema, pageSchema } from '../../common/pagination/pagination.js';
import { userSummarySchema } from '../directory/user-summary.service.js';
import { languageQuerySchema } from '../reference-data/reference-data.schemas.js';

export const deckQuerySchema = languageQuerySchema.extend({
  limit: z.coerce.number().int().min(1).max(20).default(10),
});
export type DeckQuery = z.infer<typeof deckQuerySchema>;

/** One person as the Meet card shows them. Nothing private: no exact age, email or birthday. */
export const meetCardSchema = z.object({
  id: z.uuid(),
  displayName: z.string(),
  ageRange: z.string().nullable(),
  city: z.string().nullable(),
  bio: z.string().nullable(),
  university: z.string().nullable(),
  workplace: z.string().nullable(),
  isPhotoVerified: z.boolean(),
  /** Used the app in the last three days, for people who show that. */
  recentlyActive: z.boolean(),
  /** Only when both people share their distance. */
  distanceKm: z.number().int().nullable(),
  /** Away from their own city: travelling, or (if they share distance) somewhere else. */
  away: z.boolean(),
  /** They take messages from people they have not matched with. */
  takesMessages: z.boolean(),
  /** Signed links, the main photo first. */
  photos: z.array(z.string()),
  teach: z.array(z.string()),
  learn: z.array(z.string()),
  interests: z.array(z.string()),
  prompts: z.array(z.object({ question: z.string(), answer: z.string() })),
});
export type MeetCard = z.infer<typeof meetCardSchema>;

export const meetDeckSchema = z.object({ items: z.array(meetCardSchema) });

export const swipeSchema = z.object({
  targetId: z.uuid(),
  direction: z.enum(['like', 'pass']),
});
export type SwipeInput = z.infer<typeof swipeSchema>;

export const swipeResultSchema = z.object({
  matched: z.boolean(),
  /** The chat with the person, on a match. */
  conversationId: z.uuid().nullable(),
  /** Null when unlimited. */
  likesLeft: z.number().int().nullable(),
});
export type SwipeResult = z.infer<typeof swipeResultSchema>;

export const planSchema = z.enum(['weekly', 'monthly', 'premium']);

export const meetStatusSchema = z.object({
  /** "Show me on Meet" is on. Off, only people this person liked can see them. */
  visible: z.boolean(),
  /** An approved main photo: without one nobody can be shown to anybody. */
  hasPhoto: z.boolean(),
  /** Null when unlimited (Premium). */
  likesLeft: z.number().int().nullable(),
  /** Messages without matching left this month. Zero without Premium. */
  messagesLeft: z.number().int(),
  likedYouCount: z.number().int(),
  viewersCount: z.number().int(),
  plus: z
    .object({
      plan: planSchema,
      expiresAt: z.iso.datetime(),
      /** Who liked me is not part of the weekly plan. */
      seesLikedYou: z.boolean(),
    })
    .nullable(),
  boost: z
    .object({
      endsAt: z.iso.datetime(),
      impressions: z.number().int(),
      likesGained: z.number().int(),
      passesGained: z.number().int(),
    })
    .nullable(),
  /** A boost that was bought, or came with Premium, and has not been started. */
  boostReady: z.boolean(),
  /** The other city being browsed; null at home. `endsAt` while it is the free day. */
  travel: z
    .object({ cityId: z.uuid(), city: z.string(), endsAt: z.iso.datetime().nullable() })
    .nullable(),
  travelTrialAvailable: z.boolean(),
});
export type MeetStatus = z.infer<typeof meetStatusSchema>;

export const meetPeopleQuerySchema = cursorQuerySchema.omit({ cursor: true }).extend({
  cursor: z.string().max(300).optional(),
});
export type MeetPeopleQuery = z.infer<typeof meetPeopleQuerySchema>;

/** "Liked you" and "Profile viewers": the number is free, the people are part of Meet Plus. */
export const meetPeopleSchema = pageSchema(
  z.object({ user: userSummarySchema, at: z.iso.datetime() }),
).extend({ count: z.number().int(), locked: z.boolean() });
export type MeetPeople = z.infer<typeof meetPeopleSchema>;

export const startBoostSchema = z
  .object({
    audience: z.enum(['everyone', 'women', 'men']).default('everyone'),
    minAge: z.number().int().min(18).max(100).optional(),
    maxAge: z.number().int().min(18).max(100).optional(),
  })
  .refine((v) => !v.minAge || !v.maxAge || v.minAge <= v.maxAge, {
    message: 'The youngest age must not be above the oldest',
    path: ['maxAge'],
  });
export type StartBoostInput = z.infer<typeof startBoostSchema>;

export const meetLocationSchema = z.object({
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
});
export type MeetLocation = z.infer<typeof meetLocationSchema>;

/** A first message to someone without matching. Premium. */
export const meetMessageSchema = z.object({
  targetId: z.uuid(),
  body: z.string().trim().min(1).max(1000),
});
export type MeetMessageInput = z.infer<typeof meetMessageSchema>;
export const meetMessageResultSchema = z.object({ conversationId: z.uuid() });

export const travelSchema = z.object({ cityId: z.uuid().nullable() });
export const travelCitiesSchema = z.object({
  items: z.array(z.object({ id: z.uuid(), name: z.string(), popular: z.boolean() })),
});
export type TravelCities = z.infer<typeof travelCitiesSchema>;
