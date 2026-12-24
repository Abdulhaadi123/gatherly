import { z } from 'zod';
import { emailSchema } from '../auth/auth.schemas.js';

/** New people one member may score in 24 hours. Changing a score already given is free. */
export const NEW_SCORES_A_DAY = 3;
/** Selfies one person may send for review in 24 hours. */
export const FACE_CHECKS_A_DAY = 3;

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
  status: z.enum(['none', 'pending', 'approved', 'rejected']),
  /** Why the last one was turned down. */
  reason: z.string().nullable(),
  submittedAt: z.iso.datetime().nullable(),
});
export type FaceCheckState = z.infer<typeof faceCheckStatusSchema>;

export const faceCheckSubmitSchema = z.object({ key: z.string().min(10).max(300) });

// ── Appeals ─────────────────────────────────────────────────────────────────────────
export const appealSchema = z.object({
  email: emailSchema,
  password: z.string().min(1).max(128),
  message: z.string().trim().min(10).max(1000),
});
export const appealResultSchema = z.object({ ok: z.literal(true) });
