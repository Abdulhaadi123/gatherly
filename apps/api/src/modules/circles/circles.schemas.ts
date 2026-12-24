import { z } from 'zod';
import { pageSchema } from '../../common/pagination/pagination.js';
import { searchTopicSchema } from '../../common/search/topics.js';
import { ALLOWED_IMAGE_TYPES } from '../../infrastructure/storage/object-storage.js';
import { userSummarySchema } from '../directory/user-summary.service.js';

/** The twelve categories of the create form, in the order the app shows them. */
export const CIRCLE_CATEGORIES = [
  'TECHNOLOGY',
  'BUSINESS',
  'ARTS_CULTURE',
  'SPORTS_FITNESS',
  'EDUCATION',
  'SOCIAL',
  'HOBBIES',
  'GAMING',
  'FOOD_COOKING',
  'TRAVEL_OUTDOORS',
  'WELLNESS',
  'OTHER',
] as const;
export const categorySchema = z.enum(CIRCLE_CATEGORIES);

export const MAX_NAME_LENGTH = 26;
export const MAX_DESCRIPTION_WORDS = 45;
export const MAX_PENDING_CIRCLES = 3;
export const COVER_FOLDER = 'circle-covers';

export const wordCount = (text: string) => text.trim().split(/\s+/).filter(Boolean).length;

// ── Requests ────────────────────────────────────────────────────────────────────────
const descriptionSchema = z
  .string()
  .trim()
  .min(1)
  .max(600)
  .refine(
    (v) => wordCount(v) <= MAX_DESCRIPTION_WORDS,
    `Use at most ${MAX_DESCRIPTION_WORDS} words`,
  );

export const createCircleSchema = z.object({
  name: z
    .string()
    .trim()
    .transform((v) => v.replace(/\s+/g, ' '))
    .pipe(
      z
        .string()
        .min(3)
        .max(MAX_NAME_LENGTH)
        .regex(/^[^\p{C}]+$/u, 'Invalid characters'),
    ),
  description: descriptionSchema,
  category: categorySchema,
  /** A skill, or null for "Not targeting a specific skill". The key itself is required: the person must choose. */
  skillId: z.uuid().nullable(),
  coverKey: z.string().min(10).max(300),
  showCreator: z.boolean(),
});
export type CreateCircleInput = z.infer<typeof createCircleSchema>;

export const updateCircleSchema = z
  .object({
    description: descriptionSchema,
    category: categorySchema,
    skillId: z.uuid().nullable(),
    coverKey: z.string().min(10).max(300),
    showCreator: z.boolean(),
    /** Turning it off lets in everybody who is waiting. */
    requiresApproval: z.boolean(),
  })
  .partial()
  .refine((circle) => Object.keys(circle).length > 0, 'Change at least one thing');
export type UpdateCircleInput = z.infer<typeof updateCircleSchema>;

export const memberRoleSchema = z.object({ role: z.enum(['ADMIN', 'MEMBER']) });

export const coverUploadRequestSchema = z.object({
  contentType: z.enum(ALLOWED_IMAGE_TYPES),
  sizeBytes: z.number().int().positive(),
});

/** Browse and search. `cursor` is opaque: pass back what the previous page returned. */
export const circleListQuerySchema = z.object({
  q: z.string().trim().min(2).max(60).optional().describe('Part of a circle name'),
  topic: searchTopicSchema.optional().describe('A search shortcut: also find circles of that kind'),
  category: categorySchema.optional(),
  cityId: z.uuid().optional().describe('Only this city (default: your city first, then the rest)'),
  /** Search results keep circles you already belong to; the "suggested" list hides them. */
  includeJoined: z
    .union([z.boolean(), z.enum(['true', 'false']).transform((v) => v === 'true')])
    .default(false),
  cursor: z.string().max(300).optional(),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});
export type CircleListQuery = z.infer<typeof circleListQuerySchema>;

export const inviteSchema = z.object({
  userIds: z.array(z.uuid()).min(1).max(50),
});

export const decideRequestSchema = z.object({ decision: z.enum(['accept', 'decline']) });

// ── Responses ───────────────────────────────────────────────────────────────────────
export const circleStatusSchema = z.enum(['PENDING', 'APPROVED', 'REJECTED', 'ARCHIVED']);
export const myStatusSchema = z.enum(['none', 'member', 'admin', 'owner', 'requested']);
export type MyStatus = z.infer<typeof myStatusSchema>;

export const circleCardSchema = z.object({
  id: z.uuid(),
  name: z.string(),
  category: categorySchema,
  coverUrl: z.string(),
  memberCount: z.number().int(),
  city: z.object({ id: z.uuid(), name: z.string(), nameAr: z.string().nullable() }),
  /** "Request to join" instead of "Join". */
  requiresApproval: z.boolean(),
  status: circleStatusSchema,
  myStatus: myStatusSchema,
  /** The Lounge of a city: made by the app, everybody there is in it, and it has a group chat. */
  isLounge: z.boolean(),
});
export type CircleCard = z.infer<typeof circleCardSchema>;
/** A circle on the profile of the person who runs it. */
export const ledCircleSchema = circleCardSchema.pick({
  id: true,
  name: true,
  coverUrl: true,
  memberCount: true,
});
export type LedCircle = z.infer<typeof ledCircleSchema>;
export const circlePageSchema = pageSchema(circleCardSchema);

export const circleDetailSchema = circleCardSchema.extend({
  description: z.string(),
  skill: z.object({ id: z.uuid(), name: z.string() }).nullable(),
  createdAt: z.iso.datetime(),
  /** "Run by": only when the creator chose to show their name. */
  runBy: userSummarySchema.nullable(),
  /** Why the circle was turned down. Only the creator sees it. */
  reviewNote: z.string().nullable(),
  /** Waiting join requests: only circle admins get a number. */
  pendingRequests: z.number().int(),
  canInvite: z.boolean(),
});
export type CircleDetail = z.infer<typeof circleDetailSchema>;

export const membershipResultSchema = z.object({ myStatus: myStatusSchema });

export const memberSchema = z.object({
  user: userSummarySchema,
  role: z.enum(['MEMBER', 'ADMIN', 'OWNER']),
  joinedAt: z.iso.datetime(),
});
export const memberPageSchema = pageSchema(memberSchema);

export const joinRequestSchema = z.object({
  user: userSummarySchema,
  requestedAt: z.iso.datetime(),
});
export const joinRequestPageSchema = pageSchema(joinRequestSchema);

export const removedPageSchema = pageSchema(
  z.object({ user: userSummarySchema, removedAt: z.iso.datetime() }),
);

export const invitableSchema = z.object({
  user: userSummarySchema,
  state: z.enum(['can_invite', 'member', 'invited']),
});
export const invitablePageSchema = pageSchema(invitableSchema);

export const inviteResultSchema = z.object({ invited: z.number().int() });
