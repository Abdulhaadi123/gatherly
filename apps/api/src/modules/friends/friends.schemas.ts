import { z } from 'zod';
import { pageSchema } from '../../common/pagination/pagination.js';
import { userSummarySchema } from '../directory/user-summary.service.js';

export const relationshipSchema = z.object({
  state: z.enum(['none', 'connected', 'request_sent', 'request_received']),
  connectionId: z.uuid().nullable(),
});
export type Relationship = z.infer<typeof relationshipSchema>;

export const friendCodeSchema = z.object({
  code: z.string().describe('8 characters, valid for 3 days'),
  expiresAt: z.iso.datetime(),
});

export const lookupCodeSchema = z.object({
  code: z
    .string()
    .trim()
    .regex(/^[A-Za-z0-9]{8}$/, 'Codes have 8 letters and numbers')
    .transform((v) => v.toUpperCase()),
});
export const lookupResultSchema = z.object({
  user: userSummarySchema,
  relationship: relationshipSchema,
});

export const createConnectionSchema = z.object({ userId: z.uuid() });
export const respondSchema = z.object({ action: z.enum(['accept', 'decline']) });

export const connectionSchema = z.object({
  id: z.uuid(),
  status: z.enum(['PENDING', 'ACCEPTED', 'DECLINED']),
  user: userSummarySchema,
  createdAt: z.iso.datetime(),
});
export const connectionPageSchema = pageSchema(connectionSchema);

export const blockedPageSchema = pageSchema(
  z.object({ id: z.uuid(), user: userSummarySchema, blockedAt: z.iso.datetime() }),
);

export const REPORT_REASONS = [
  'spam',
  'harassment',
  'fake_profile',
  'inappropriate_photos',
  'underage',
  'scam',
  'other',
] as const;
export const reportSchema = z.object({
  reason: z.enum(REPORT_REASONS),
  details: z.string().trim().max(1000).optional(),
});
export const reportResultSchema = z.object({ ok: z.literal(true) });
