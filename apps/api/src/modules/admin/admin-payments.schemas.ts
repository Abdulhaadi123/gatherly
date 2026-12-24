import { z } from 'zod';
import { pageSchema } from '../../common/pagination/pagination.js';

const person = z.object({ id: z.uuid(), displayName: z.string(), email: z.string() });
const eventRef = z.object({ id: z.uuid(), title: z.string() });
const paging = {
  cursor: z.uuid().optional(),
  limit: z.coerce.number().int().min(1).max(50).default(20),
};

export const adminPaymentListQuerySchema = z.object({
  status: z.enum(['SUBMITTED', 'VERIFIED', 'FAILED', 'REFUNDED']).default('SUBMITTED'),
  ...paging,
});
export type AdminPaymentListQuery = z.infer<typeof adminPaymentListQuerySchema>;
export const adminPaymentSchema = z.object({
  id: z.uuid(),
  status: z.string(),
  amountMinor: z.number().int(),
  reference: z.string().nullable(),
  proofUrl: z.string().nullable(),
  user: person,
  event: eventRef.nullable(),
  createdAt: z.iso.datetime(),
});
export const adminPaymentPageSchema = pageSchema(adminPaymentSchema);
export const adminPaymentResultSchema = z.object({ id: z.uuid(), status: z.string() });

export const adminRefundListQuerySchema = z.object({
  status: z.enum(['OPEN', 'APPROVED', 'REJECTED', 'PAID']).default('OPEN'),
  ...paging,
});
export type AdminRefundListQuery = z.infer<typeof adminRefundListQuerySchema>;
export const adminRefundSchema = z.object({
  id: z.uuid(),
  status: z.string(),
  reason: z.string(),
  amountMinor: z.number().int(),
  /** Where to send it back. Empty until the buyer has said. */
  accountDetails: z.string().nullable(),
  user: person,
  event: eventRef.nullable(),
  createdAt: z.iso.datetime(),
});
export const adminRefundPageSchema = pageSchema(adminRefundSchema);

export const adminPayoutDueSchema = z.object({
  items: z.array(
    z.object({
      host: person,
      availableMinor: z.number().int(),
      account: z
        .object({ provider: z.string(), accountTitle: z.string(), accountNumber: z.string() })
        .nullable(),
    }),
  ),
});
export const adminPayoutSchema = z.object({
  hostId: z.uuid(),
  /** The transaction number of the transfer just made. */
  reference: z.string().trim().min(4).max(60),
});
export const adminPayoutResultSchema = z.object({ id: z.uuid(), amountMinor: z.number().int() });

export const featuredSchema = z.object({ featured: z.boolean() });
export const instructionsSchema = z.object({ instructions: z.string().trim().max(1000) });
export const adminOkSchema = z.object({ ok: z.literal(true) });
