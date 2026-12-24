import { z } from 'zod';

/** The fields we use from a RevenueCat webhook. Everything else in it is ignored. */
export const storeEventSchema = z.object({
  event: z.object({
    type: z.string().max(60),
    app_user_id: z.string().max(200),
    product_id: z.string().max(200),
    store: z.string().max(40),
    transaction_id: z.string().max(200).optional(),
    original_transaction_id: z.string().max(200).optional(),
    expiration_at_ms: z.number().int().nullish(),
    purchased_at_ms: z.number().int().nullish(),
    price_in_purchased_currency: z.number().nullish(),
    currency: z.string().max(3).nullish(),
    cancel_reason: z.string().max(60).nullish(),
  }),
});
export type StoreEvent = z.infer<typeof storeEventSchema>['event'];
