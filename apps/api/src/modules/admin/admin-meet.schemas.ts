import { z } from 'zod';
import { cursorQuerySchema, pageSchema } from '../../common/pagination/pagination.js';

export const adminSubscriptionPageSchema = pageSchema(
  z.object({
    id: z.uuid(),
    user: z.object({ id: z.uuid(), displayName: z.string(), email: z.string() }),
    plan: z.enum(['WEEKLY', 'MONTHLY', 'PREMIUM']),
    store: z.enum(['GOOGLE_PLAY', 'APPLE']),
    status: z.enum(['ACTIVE', 'GRACE', 'EXPIRED', 'CANCELLED', 'REFUNDED']),
    autoRenew: z.boolean(),
    /** Given by an admin rather than bought. */
    granted: z.boolean(),
    expiresAt: z.iso.datetime(),
    createdAt: z.iso.datetime(),
  }),
);
export const adminSubscriptionQuerySchema = cursorQuerySchema;

export const adminBoostPageSchema = pageSchema(
  z.object({
    id: z.uuid(),
    user: z.object({ id: z.uuid(), displayName: z.string(), email: z.string() }),
    audience: z.enum(['EVERYONE', 'WOMEN', 'MEN']),
    minAge: z.number().int().nullable(),
    maxAge: z.number().int().nullable(),
    startsAt: z.iso.datetime(),
    endsAt: z.iso.datetime(),
    impressions: z.number().int(),
    likesGained: z.number().int(),
    passesGained: z.number().int(),
    /** Given by an admin rather than bought. */
    granted: z.boolean(),
  }),
);

export const adminGrantSchema = z.object({
  email: z.email().max(200),
  /** A plan for some days, or a 12-hour boost that starts now. */
  grant: z.enum(['weekly', 'monthly', 'premium', 'boost']),
  reason: z.string().trim().min(3).max(300),
});
export type AdminGrantInput = z.infer<typeof adminGrantSchema>;
export const adminGrantResultSchema = z.object({ id: z.uuid() });
