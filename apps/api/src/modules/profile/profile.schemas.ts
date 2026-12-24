import { z } from 'zod';
import { MAX_AGE, MIN_AGE, ageOn } from '../../common/utils/age.js';
import { ALLOWED_IMAGE_TYPES } from '../../infrastructure/storage/object-storage.js';
import { displayNameSchema, languageSchema } from '../auth/auth.schemas.js';
import { userSummarySchema } from '../directory/user-summary.service.js';

// ── Requests ────────────────────────────────────────────────────────────────────────
const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .transform((v) => (v === '' ? null : v))
    .nullable();

const birthDateSchema = z.iso.date().refine((value) => {
  const age = ageOn(new Date(`${value}T00:00:00Z`));
  return age >= MIN_AGE && age <= MAX_AGE;
}, `You must be between ${MIN_AGE} and ${MAX_AGE}`);

export const updateProfileSchema = z.object({
  displayName: displayNameSchema
    .optional()
    .describe('Only until the profile is first sent for review; after that, a change request'),
  bio: optionalText(500).optional(),
  university: optionalText(80).optional(),
  workplace: optionalText(80).optional(),
  cityId: z.uuid().nullable().optional(),
  dateOfBirth: birthDateSchema.optional(),
  gender: z.enum(['MALE', 'FEMALE', 'OTHER']).optional(),
  language: languageSchema.optional(),
});
export type UpdateProfileInput = z.infer<typeof updateProfileSchema>;

const idList = (max: number) =>
  z
    .array(z.uuid())
    .max(max)
    .refine((ids) => new Set(ids).size === ids.length, 'Duplicates are not allowed');

/** "I can teach" and "I want to learn": five of each. */
export const replaceSkillsSchema = z.object({ teach: idList(5), learn: idList(5) });
export const replaceInterestsSchema = z.object({ interestIds: idList(10) });

/** Conversation starters: up to three answers, the first one shows on the Meet card. */
export const replacePromptsSchema = z.object({
  answers: z
    .array(z.object({ questionId: z.uuid(), answer: z.string().trim().min(1).max(200) }))
    .max(3)
    .refine(
      (a) => new Set(a.map((x) => x.questionId)).size === a.length,
      'Choose a different question for each answer',
    ),
});

export const uploadUrlRequestSchema = z.object({
  contentType: z.enum(ALLOWED_IMAGE_TYPES),
  sizeBytes: z.number().int().positive(),
});
export const registerPhotoSchema = z.object({ key: z.string().min(10).max(300) });
export const setMainPhotoSchema = z.object({ isMain: z.literal(true) });

export const updateSettingsSchema = z
  .object({
    pushMessages: z.boolean(),
    pushAllMention: z.boolean(),
    pushConnections: z.boolean(),
    pushCommunities: z.boolean(),
    pushEvents: z.boolean(),
    pushGames: z.boolean(),
    pushDiscovery: z.boolean(),
    emailUpcomingEvents: z.boolean(),
    emailPlanReplies: z.boolean(),
    showOnMeet: z.boolean(),
    smallGroupActivities: z.boolean(),
    readReceipts: z.boolean(),
    showActiveStatus: z.boolean(),
    activityToFriends: z.boolean(),
    messagesBeforeMatch: z.boolean(),
    weeklyRecap: z.boolean(),
    shareDistance: z.boolean(),
    darkMode: z.enum(['system', 'light', 'dark']),
  })
  .partial();
export type UpdateSettingsInput = z.infer<typeof updateSettingsSchema>;

export const createChangeRequestSchema = z.discriminatedUnion('field', [
  z.object({ field: z.literal('NAME'), newValue: displayNameSchema }),
  z.object({ field: z.literal('GENDER'), newValue: z.enum(['MALE', 'FEMALE', 'OTHER']) }),
]);
export type CreateChangeRequestInput = z.infer<typeof createChangeRequestSchema>;

// ── Responses ───────────────────────────────────────────────────────────────────────
export const photoSchema = z.object({
  id: z.uuid(),
  /** Short-lived signed link. Do not store it; fetch the profile again instead. */
  url: z.string(),
  position: z.number().int(),
  isMain: z.boolean(),
  status: z.enum(['PENDING', 'APPROVED', 'REJECTED']),
});

const namedRef = z.object({ id: z.uuid(), slug: z.string(), name: z.string() });

export const meSchema = z.object({
  id: z.uuid(),
  email: z.string(),
  displayName: z.string(),
  status: z.enum(['PENDING_APPROVAL', 'ACTIVE', 'SUSPENDED', 'BANNED', 'DEACTIVATED', 'DELETED']),
  emailVerified: z.boolean(),
  /** The sign-up steps are done and the profile was sent for review. */
  onboardingCompleted: z.boolean(),
  language: languageSchema,
  bio: z.string().nullable(),
  university: z.string().nullable(),
  workplace: z.string().nullable(),
  city: z.object({ id: z.uuid(), name: z.string(), nameAr: z.string().nullable() }).nullable(),
  /** Private: only the owner ever receives this. */
  dateOfBirth: z.string().nullable(),
  ageRange: z.string().nullable(),
  gender: z.enum(['MALE', 'FEMALE', 'OTHER']).nullable(),
  photos: z.array(photoSchema),
  teach: z.array(namedRef),
  learn: z.array(namedRef),
  interests: z.array(namedRef),
  prompts: z.array(
    z.object({
      questionId: z.uuid(),
      question: z.string(),
      answer: z.string(),
      position: z.number().int(),
    }),
  ),
  completion: z.object({
    percent: z.number().int(),
    nextStep: z
      .enum([
        'add_photo',
        'add_bio',
        'add_city',
        'add_birthday',
        'add_learn',
        'add_teach',
        'add_prompt',
        'add_work',
        'add_interests',
      ])
      .nullable(),
  }),
  stats: z
    .object({
      meetups: z.number().int(),
      plansCreated: z.number().int(),
      circles: z.number().int(),
    })
    .describe('The counters on the own profile'),
  memberSince: z.iso.datetime(),
  trustScore: z.number(),
  /** How many members have scored me; 0 reads as "New". */
  trustCount: z.number().int(),
  isPhotoVerified: z.boolean(),
  hostRating: z.object({ average: z.number(), count: z.number().int() }),
  pendingChangeRequests: z.array(z.enum(['NAME', 'GENDER'])),
  lastApprovalNote: z
    .string()
    .nullable()
    .describe('Why the profile was sent back, if an admin asked for changes'),
});
export type MeDto = z.infer<typeof meSchema>;

export const uploadTicketSchema = z.object({
  url: z.string(),
  fields: z.record(z.string(), z.string()),
  key: z.string(),
  expiresInSeconds: z.number().int(),
});

export const settingsSchema = updateSettingsSchema.required();

/** The body may be missing: older apps send none. */
export const completeOnboardingSchema = z.preprocess(
  (body) => body ?? {},
  z.object({
    /** From a member who invites me: I am let in without waiting. */
    referralCode: z
      .string()
      .trim()
      .toUpperCase()
      .regex(/^[A-Z0-9]{8}$/, 'A referral code has 8 letters and numbers')
      .optional(),
  }),
);

export const changeRequestSchema = z.object({
  id: z.uuid(),
  field: z.enum(['NAME', 'GENDER']),
  newValue: z.string(),
  status: z.enum(['PENDING', 'APPROVED', 'REJECTED']),
  reason: z.string().nullable(),
  createdAt: z.iso.datetime(),
});

const count = z.number().int();
export const activityCountsSchema = z.object({
  events: count,
  circles: count,
  people: count,
  photos: count,
  /** Whom I write with most, in private chats. */
  closest: z.object({ user: userSummarySchema, messages: count }).nullable(),
});
