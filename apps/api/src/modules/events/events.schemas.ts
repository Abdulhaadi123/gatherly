import { z } from 'zod';
import { pageSchema } from '../../common/pagination/pagination.js';
import { searchTopicSchema } from '../../common/search/topics.js';
import { ComplimentKind } from '../../generated/prisma/enums.js';
import { ALLOWED_IMAGE_TYPES } from '../../infrastructure/storage/object-storage.js';
import { userSummarySchema } from '../directory/user-summary.service.js';

export const COVER_FOLDER = 'event-covers';
export const MIN_TICKET_MINOR = 30_000; // Rs 300
export const MAX_TICKET_TYPES = 5;
export const MAX_CO_HOSTS = 5;
export const MAX_EVENT_DAYS = 7;

export const eventCategorySchema = z.enum([
  'SOCIAL',
  'GAMES',
  'FOOD_DRINK',
  'ARTS_CRAFTS',
  'SPORTS',
  'OUTDOORS',
  'LEARNING',
  'MUSIC',
]);
export type EventCategory = z.infer<typeof eventCategorySchema>;
export const audienceSchema = z.enum(['EVERYONE', 'MEN_ONLY', 'WOMEN_ONLY']);

/** Payment must go through the platform: an IBAN or a long account number may not be written in. */
export function mentionsBankAccount(text: string): boolean {
  return /PK\d{2}\s?[A-Z]{4}[\s\d]{16,}/i.test(text) || /(?:\d[ -]?){12,}/.test(text);
}

// ── Requests ────────────────────────────────────────────────────────────────────────
const title = z.string().trim().min(3).max(200);
/** May be empty. The default is added where an event is created, never on a change. */
const description = z
  .string()
  .trim()
  .max(5000)
  .refine((text) => !mentionsBankAccount(text), 'Do not write bank details in the description');
const area = z.string().trim().min(2).max(120);
const venue = z.string().trim().min(2).max(200);
const coverKey = z.string().min(10).max(300);
const when = z.iso.datetime();
const capacity = z.number().int().min(1).max(10_000);

export const ticketTypeInputSchema = z.object({
  name: z.string().trim().min(1).max(40),
  priceMinor: z.number().int().min(MIN_TICKET_MINOR).max(10_000_000),
  quantity: z.number().int().min(1).max(10_000).optional(),
});

const startsBeforeItEnds = (e: { startsAt: string; endsAt: string }) => {
  const length = Date.parse(e.endsAt) - Date.parse(e.startsAt);
  return length > 0 && length <= MAX_EVENT_DAYS * 86_400_000;
};

export const createEventSchema = z
  .object({
    title,
    description: description.default(''),
    category: eventCategorySchema,
    skillId: z.uuid().optional(),
    circleId: z.uuid().optional(),
    startsAt: when,
    endsAt: when,
    /** A rough place everyone can read. */
    area,
    /** The exact place, shown only to people with a confirmed seat. */
    venue,
    /** Left out when duplicating: the earlier event's picture is used. */
    coverKey: coverKey.optional(),
    audience: audienceSchema.default('EVERYONE'),
    registrationClosesHoursBefore: z.number().int().min(0).max(72).default(4),
    capacity: capacity.optional(),
    requiresApproval: z.boolean().default(false),
    /** Empty = a free event. */
    ticketTypes: z.array(ticketTypeInputSchema).max(MAX_TICKET_TYPES).default([]),
    coHostIds: z.array(z.uuid()).max(MAX_CO_HOSTS).default([]),
    duplicatedFromId: z.uuid().optional(),
    conductAccepted: z.literal(true, 'Accept the host code of conduct'),
  })
  .refine((e) => e.coverKey || e.duplicatedFromId, {
    message: 'Add a cover picture',
    path: ['coverKey'],
  })
  .refine(startsBeforeItEnds, {
    message: `End after the start, and within ${MAX_EVENT_DAYS} days`,
    path: ['endsAt'],
  })
  .refine((e) => Date.parse(e.startsAt) > Date.now(), {
    message: 'Choose a time in the future',
    path: ['startsAt'],
  });
export type CreateEventInput = z.infer<typeof createEventSchema>;

/** Who may attend and whether it costs money are fixed at creation. */
export const updateEventSchema = z
  .object({ title, description, area, venue, coverKey, startsAt: when, endsAt: when, capacity })
  .partial()
  .refine((e) => Object.keys(e).length > 0, 'Change at least one thing');
export type UpdateEventInput = z.infer<typeof updateEventSchema>;

export const eventListQuerySchema = z.object({
  when: z.enum(['upcoming', 'past']).default('upcoming'),
  category: eventCategorySchema.optional(),
  circleId: z.uuid().optional(),
  /** Only this person's events, wherever they are (the host's earlier ones on an event page). */
  hostId: z.uuid().optional(),
  /** Only events I have asked for or hold a seat at. */
  going: z.stringbool().optional(),
  q: z
    .string()
    .trim()
    .min(2)
    .max(60)
    .optional()
    .describe('Part of an event title, a host name or a circle name'),
  topic: searchTopicSchema.optional().describe('A search shortcut: also find events of that kind'),
  cursor: z.string().max(300).optional(),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});
export type EventListQuery = z.infer<typeof eventListQuerySchema>;

export const eventPageQuerySchema = z.object({
  cursor: z.string().max(300).optional(),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});
export type EventPageQuery = z.infer<typeof eventPageQuerySchema>;

export const eventCoverUploadSchema = z.object({
  contentType: z.enum(ALLOWED_IMAGE_TYPES),
  sizeBytes: z.number().int().positive(),
});

export const eventInviteSchema = z.object({
  /** Connections to ask along. */
  userIds: z.array(z.uuid()).min(1).max(10),
});

export const registerSchema = z.object({
  /** Required for a paid event. */
  ticketTypeId: z.uuid().optional(),
});

export const coHostAnswerSchema = z.object({ decision: z.enum(['accept', 'decline']) });

export const reviewSchema = z.object({
  rating: z.number().int().min(1).max(5),
  body: z.string().trim().max(1000).optional(),
});

export const complimentKindSchema = z.enum(ComplimentKind);
export const giveComplimentSchema = z.object({ userId: z.uuid(), kind: complimentKindSchema });

// ── Responses ───────────────────────────────────────────────────────────────────────
export const registrationStatusSchema = z.enum([
  'requested',
  'payment_pending',
  'confirmed',
  'declined',
  'cancelled',
  'refunded',
  'attended',
]);
export const myEventStatusSchema = z.enum([
  'host',
  'cohost',
  'none',
  ...registrationStatusSchema.options,
]);
export type MyEventStatus = z.infer<typeof myEventStatusSchema>;

export const eventCardSchema = z.object({
  id: z.uuid(),
  title: z.string(),
  category: eventCategorySchema,
  coverUrl: z.string(),
  startsAt: z.iso.datetime(),
  endsAt: z.iso.datetime(),
  area: z.string(),
  city: z.object({ id: z.uuid(), name: z.string(), nameAr: z.string().nullable() }),
  circle: z.object({ id: z.uuid(), name: z.string() }).nullable(),
  host: userSummarySchema.nullable(),
  /** Put up by the app itself: there is no host, the guests decide together. */
  isHostless: z.boolean(),
  audience: audienceSchema,
  isPaid: z.boolean(),
  /** The cheapest ticket, in paisa. Null for a free event. */
  fromPriceMinor: z.number().int().nullable(),
  capacity: z.number().int().nullable(),
  attendeeCount: z.number().int(),
  /** Asked for a seat, or still have to pay for one. */
  pendingCount: z.number().int(),
  isFeatured: z.boolean(),
  status: z.enum(['PUBLISHED', 'CANCELLED', 'ENDED']),
  myStatus: myEventStatusSchema,
  /** What the people who came said. Null until the first rating. */
  rating: z.object({ average: z.number(), count: z.number().int() }).nullable(),
  /** The latest thing somebody wrote about it, shortened. Only for a finished event. */
  quote: z.string().nullable(),
  skill: z.object({ id: z.uuid(), name: z.string(), nameAr: z.string().nullable() }).nullable(),
});
export type EventCard = z.infer<typeof eventCardSchema>;
export const eventPageSchema = pageSchema(eventCardSchema);

export const myRegistrationSchema = z.object({
  id: z.uuid(),
  status: registrationStatusSchema,
  ticketTypeId: z.uuid().nullable(),
  priceMinor: z.number().int().nullable(),
  paymentDueAt: z.iso.datetime().nullable(),
  /** The latest payment sent for this seat, if any. */
  payment: z
    .object({
      id: z.uuid(),
      status: z.enum([
        'PENDING',
        'SUBMITTED',
        'VERIFIED',
        'FAILED',
        'REFUNDED',
        'PARTIALLY_REFUNDED',
      ]),
    })
    .nullable(),
});

export const eventDetailSchema = eventCardSchema.extend({
  description: z.string(),
  /** Null until the viewer holds a confirmed seat (or runs the event). */
  venue: z.string().nullable(),
  coHosts: z.array(userSummarySchema),
  ticketTypes: z.array(
    z.object({
      id: z.uuid(),
      name: z.string(),
      priceMinor: z.number().int(),
      /** Null = no limit. */
      left: z.number().int().nullable(),
    }),
  ),
  requiresApproval: z.boolean(),
  registrationClosesAt: z.iso.datetime(),
  registrationOpen: z.boolean(),
  /** The start time has passed: the server's clock, not the phone's. */
  started: z.boolean(),
  hostRating: z.object({ average: z.number().nullable(), count: z.number().int() }),
  myRegistration: myRegistrationSchema.nullable(),
  /** The stars I gave the host for this event, once I have. */
  myRating: z.number().int().nullable(),
  /** I was asked to co-host and have not answered. */
  coHostInvite: z.boolean(),
  /** Join requests waiting. Zero for everyone but the hosts. */
  pendingRequests: z.number().int(),
});
export type EventDetail = z.infer<typeof eventDetailSchema>;

export const registrationResultSchema = z.object({
  id: z.uuid(),
  status: registrationStatusSchema,
});

export const attendeeSchema = z.object({
  registrationId: z.uuid(),
  user: userSummarySchema,
  status: registrationStatusSchema,
  requestedAt: z.iso.datetime(),
});
export const attendeePageSchema = pageSchema(attendeeSchema);

export const attendeeQuerySchema = z.object({
  status: z.enum(['requested', 'payment_pending', 'confirmed']).default('requested'),
  cursor: z.uuid().optional(),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});
export type AttendeeQuery = z.infer<typeof attendeeQuerySchema>;

export const eventReviewSchema = z.object({
  id: z.uuid(),
  rating: z.number().int(),
  body: z.string().nullable(),
  author: userSummarySchema.nullable(),
  isMine: z.boolean(),
  createdAt: z.iso.datetime(),
});
export const eventReviewPageSchema = pageSchema(eventReviewSchema);

export const inviteResultSchema = z.object({ invited: z.number().int() });

export const eventAreasSchema = z.object({ items: z.array(z.string()) });

export const topHostsSchema = z.object({
  items: z.array(
    z.object({ user: userSummarySchema, average: z.number(), count: z.number().int() }),
  ),
});

export const complimentPeopleSchema = pageSchema(
  z.object({
    user: userSummarySchema,
    /** What I already said to them after this event. */
    given: complimentKindSchema.nullable(),
  }),
);
export const complimentPageSchema = pageSchema(
  z.object({
    id: z.uuid(),
    kind: complimentKindSchema,
    event: z.object({ id: z.uuid(), title: z.string() }),
    createdAt: z.iso.datetime(),
    /** Only with Premium. */
    from: userSummarySchema.nullable(),
  }),
).extend({ seesWho: z.boolean() });
