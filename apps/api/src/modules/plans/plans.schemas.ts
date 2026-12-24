import { z } from 'zod';
import { pageSchema } from '../../common/pagination/pagination.js';
import { searchTopicSchema } from '../../common/search/topics.js';
import { ALLOWED_IMAGE_TYPES } from '../../infrastructure/storage/object-storage.js';
import { userSummarySchema } from '../directory/user-summary.service.js';

/** What people can plan, in the order the wizard shows them. `custom` = "Something else". */
export const PLAN_ACTIVITIES = [
  'coffee',
  'food',
  'sports',
  'games',
  'walk',
  'custom',
  'cinema',
  'work_study',
  'badminton',
  'padel',
  'cricket',
  'football',
  'gym',
  'book_club',
] as const;
export const activitySchema = z.enum(PLAN_ACTIVITIES);
export const skillModeSchema = z.enum(['TEACH', 'LEARN', 'PRACTICE']);

export const PLAN_LIFETIME_DAYS = 7;
/** The wizard offers today and the next six days. One extra day each side covers time zones. */
export const DAY_TOLERANCE = { before: 1, after: 7 };
export const COVER_FOLDER = 'plan-covers';
/** Conversations on this many plans in one week earn the "social starter" badge. */
export const PLANS_FOR_BADGE = 3;

const DAY_MS = 86_400_000;

function withinPlanningWindow(day: string): boolean {
  const today = Date.parse(new Date().toISOString().slice(0, 10));
  const offset = (Date.parse(day) - today) / DAY_MS;
  return offset >= -DAY_TOLERANCE.before && offset <= DAY_TOLERANCE.after;
}

// ── Requests ────────────────────────────────────────────────────────────────────────
const day = z.iso.date().refine(withinPlanningWindow, 'Choose a day within the next week');
const common = {
  title: z.string().trim().min(3).max(200),
  coverKey: z.string().min(10).max(300).optional(),
  /** How many friends the author brings along. */
  friendsCount: z.number().int().min(0).max(10).default(0),
  /** Connections to tag. Each is asked; their name appears once they accept. */
  taggedFriendIds: z.array(z.uuid()).max(10).default([]),
  friendsOnly: z.boolean().default(false),
  firstTimersWelcome: z.boolean().default(false),
  day: day.optional(),
  /** A rough place everyone who sees the plan can read. */
  area: z.string().trim().min(1).max(120).optional(),
  /** Post the plan inside a circle instead of the city. */
  circleId: z.uuid().optional(),
};

export const createPlanSchema = z.discriminatedUnion('kind', [
  z
    .object({
      kind: z.literal('REGULAR'),
      activity: activitySchema,
      activityCustom: z.string().trim().min(1).max(60).optional(),
      ...common,
    })
    .refine((plan) => plan.activity !== 'custom' || plan.activityCustom, {
      message: 'Say what the activity is',
      path: ['activityCustom'],
    }),
  z.object({
    kind: z.literal('SKILL_EXCHANGE'),
    skillId: z.uuid(),
    skillMode: skillModeSchema,
    ...common,
  }),
]);
export type CreatePlanInput = z.infer<typeof createPlanSchema>;

/** What it says stays as posted, because people answered to that. */
export const updatePlanSchema = z
  .object({
    coverKey: common.coverKey.unwrap(),
    /** False = the author takes no more answers; whoever is in stays in. */
    isOpen: z.boolean(),
  })
  .partial()
  .refine((plan) => Object.keys(plan).length > 0, 'Change at least one thing');
export type UpdatePlanInput = z.infer<typeof updatePlanSchema>;

export const coverUploadRequestSchema = z.object({
  contentType: z.enum(ALLOWED_IMAGE_TYPES),
  sizeBytes: z.number().int().positive(),
});

export const planListQuerySchema = z.object({
  /** A circle's plans. Leave out for the plans of my city. */
  circleId: z.uuid().optional(),
  q: z.string().trim().min(2).max(60).optional().describe('Part of a plan title'),
  topic: searchTopicSchema.optional().describe('A search shortcut: also find plans of that kind'),
  cursor: z.string().max(300).optional(),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});
export type PlanListQuery = z.infer<typeof planListQuerySchema>;

export const myListQuerySchema = z.object({
  cursor: z.string().max(300).optional(),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});

export const answerSchema = z.object({ decision: z.enum(['accept', 'decline']) });

// ── Responses ───────────────────────────────────────────────────────────────────────
export const myPlanStatusSchema = z.enum(['author', 'none', 'requested', 'joined', 'declined']);
export type MyPlanStatus = z.infer<typeof myPlanStatusSchema>;

export const planSchema = z.object({
  id: z.uuid(),
  kind: z.enum(['REGULAR', 'SKILL_EXCHANGE']),
  /** Null for a skill exchange. */
  activity: activitySchema.nullable(),
  activityCustom: z.string().nullable(),
  skill: z.object({ id: z.uuid(), name: z.string(), nameAr: z.string().nullable() }).nullable(),
  skillMode: skillModeSchema.nullable(),
  title: z.string(),
  coverUrl: z.string().nullable(),
  author: userSummarySchema,
  friendsCount: z.number().int(),
  friendsOnly: z.boolean(),
  firstTimersWelcome: z.boolean(),
  day: z.string().nullable(),
  area: z.string().nullable(),
  city: z.object({ id: z.uuid(), name: z.string(), nameAr: z.string().nullable() }),
  circle: z.object({ id: z.uuid(), name: z.string() }).nullable(),
  status: z.enum(['ACTIVE', 'EXPIRED', 'CANCELLED']),
  /** Takes answers. The author can stop that before the plan is over. */
  isOpen: z.boolean(),
  expiresAt: z.iso.datetime(),
  createdAt: z.iso.datetime(),
  /** People who were let in (not counting the author). */
  joinedCount: z.number().int(),
  /** People who are in or have asked to be. */
  interestedCount: z.number().int(),
  commentCount: z.number().int(),
  myStatus: myPlanStatusSchema,
  /** I was tagged by the author and have not answered yet. */
  taggedMe: z.boolean(),
});
export type PlanResponse = z.infer<typeof planSchema>;
export const planPageSchema = pageSchema(planSchema);
export const planDeckSchema = planPageSchema.extend({
  /** Some plan that is still on was swiped past, so there is something to bring back. */
  hasSkipped: z.boolean(),
});

export const planDetailSchema = planSchema.extend({
  /** Tagged friends who accepted. */
  withFriends: z.array(userSummarySchema),
  /** Who is in. Only the author and people who are in see the list. */
  participants: z.array(userSummarySchema),
  /** Join requests waiting for the author. Zero for everyone else. */
  pendingRequests: z.number().int(),
});
export type PlanDetailResponse = z.infer<typeof planDetailSchema>;

export const planProgressSchema = z.object({
  /** The Monday this week began, in the member's city. */
  weekStart: z.iso.date(),
  /** Plans I asked to join or wrote under this week, up to the goal. */
  started: z.number().int(),
  goal: z.number().int(),
  /** I have the badge, from this week or an earlier one. */
  earned: z.boolean(),
});
export type PlanProgress = z.infer<typeof planProgressSchema>;

export const participationResultSchema = z.object({ myStatus: myPlanStatusSchema });

export const planRequestSchema = z.object({
  user: userSummarySchema,
  requestedAt: z.iso.datetime(),
});
export const planRequestPageSchema = pageSchema(planRequestSchema);
