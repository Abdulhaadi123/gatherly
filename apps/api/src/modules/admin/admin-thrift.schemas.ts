import { z } from 'zod';
import { pageSchema } from '../../common/pagination/pagination.js';
import { ListingStatus } from '../../generated/prisma/enums.js';

export const adminListingListQuerySchema = z.object({
  status: z.enum(ListingStatus).default('PENDING'),
  cursor: z.uuid().optional(),
  limit: z.coerce.number().int().min(1).max(100).default(25),
});
export type AdminListingListQuery = z.infer<typeof adminListingListQuerySchema>;

export const adminListingPageSchema = pageSchema(
  z.object({
    id: z.uuid(),
    title: z.string(),
    priceMinor: z.number().int(),
    currency: z.string(),
    photoUrl: z.string(),
    city: z.string(),
    status: z.enum(ListingStatus),
    reviewNote: z.string().nullable(),
    seller: z.object({ id: z.uuid(), displayName: z.string() }),
    createdAt: z.iso.datetime(),
  }),
);

export const listingDecisionSchema = z
  .object({
    /** `remove` takes down something that is already for sale. */
    decision: z.enum(['approve', 'reject', 'remove']),
    /** The seller reads it. */
    reason: z.string().trim().max(500).optional(),
  })
  .refine((d) => d.decision === 'approve' || (d.reason?.length ?? 0) >= 3, {
    message: 'Tell the seller why',
    path: ['reason'],
  });
export type ListingDecision = z.infer<typeof listingDecisionSchema>;

export const adminListingResultSchema = z.object({ id: z.uuid(), status: z.enum(ListingStatus) });
