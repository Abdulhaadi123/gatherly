import { z } from 'zod';
import { pageSchema } from '../../common/pagination/pagination.js';

export const adminEventListQuerySchema = z.object({
  when: z.enum(['upcoming', 'past']).default('upcoming'),
  q: z.string().trim().min(2).max(60).optional(),
  cursor: z.uuid().optional(),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});
export type AdminEventListQuery = z.infer<typeof adminEventListQuerySchema>;

export const adminEventSchema = z.object({
  id: z.uuid(),
  title: z.string(),
  host: z.object({ id: z.uuid(), displayName: z.string(), email: z.string() }).nullable(),
  city: z.string(),
  startsAt: z.iso.datetime(),
  status: z.string(),
  isPaid: z.boolean(),
  isFeatured: z.boolean(),
  /** Only members of this tier (or a better one) may come. Null = everybody. */
  tier: z.number().int().nullable(),
  attendeeCount: z.number().int(),
  openReports: z.number().int(),
});
export const adminEventPageSchema = pageSchema(adminEventSchema);
