import { z } from 'zod';
import { FaceCheckProblem } from '../../generated/prisma/enums.js';
import { emailSchema } from '../auth/auth.schemas.js';
import { uploadTicketSchema } from '../profile/profile.schemas.js';
import { FACE_MOVES } from './face-rules.js';

/** New people one member may score in 24 hours. Changing a score already given is free. */
export const NEW_SCORES_A_DAY = 3;
/** Checks one person may make in 24 hours. */
export const FACE_CHECKS_A_DAY = 5;

// ── Trust score ─────────────────────────────────────────────────────────────────────
export const trustScoreInputSchema = z.object({ score: z.number().int().min(1).max(5) });

export const trustSummarySchema = z.object({
  /** Out of 5; 0 while nobody has scored them. */
  average: z.number(),
  count: z.number().int(),
  /** What I gave, or null. Nobody else's score is ever shown. */
  mine: z.number().int().nullable(),
  /** False for my own profile, and for a host whose score comes from event reviews. */
  canRate: z.boolean(),
});
export type TrustSummary = z.infer<typeof trustSummarySchema>;

// ── Face check ──────────────────────────────────────────────────────────────────────
export const faceCheckStatusSchema = z.object({
  /** `checking`: our server is comparing, ask again in a moment. `pending`: a person will look. */
  status: z.enum(['none', 'checking', 'pending', 'approved', 'rejected']),
  /** Why somebody turned the last one down, in their words. */
  reason: z.string().nullable(),
  /** What went wrong while the pictures were taken. */
  problem: z.enum(FaceCheckProblem).nullable(),
  submittedAt: z.iso.datetime().nullable(),
});
export type FaceCheckState = z.infer<typeof faceCheckStatusSchema>;

export const faceCheckStartSchema = z.object({
  id: z.uuid(),
  /** One picture for each, in this order. Left and right are the person's own. */
  moves: z.array(z.enum(FACE_MOVES)),
  /** Where the picture of each move goes. */
  uploads: z.array(uploadTicketSchema),
  /** The check has to be sent within this time. */
  expiresInSeconds: z.number().int(),
});
export type FaceCheckStart = z.infer<typeof faceCheckStartSchema>;

export const faceCheckSubmitSchema = z.object({ id: z.uuid() });

// ── Appeals ─────────────────────────────────────────────────────────────────────────
export const appealSchema = z.object({
  email: emailSchema,
  password: z.string().min(1).max(128),
  message: z.string().trim().min(10).max(1000),
});
export const appealResultSchema = z.object({ ok: z.literal(true) });
