import { z } from 'zod';
import { cursorQuerySchema, pageSchema } from '../../common/pagination/pagination.js';
import { ListingStatus } from '../../generated/prisma/enums.js';
import { userSummarySchema } from '../directory/user-summary.service.js';

export const LISTING_FOLDER = 'thrift-photos';
/** Rs 300, and a ceiling that keeps typing mistakes out. Both are checked by the database too. */
export const MIN_PRICE_MINOR = 30_000;
export const MAX_PRICE_MINOR = 1_000_000_000;

export const listingListQuerySchema = cursorQuerySchema.extend({
  q: z.string().trim().min(2).max(60).optional(),
});
export type ListingListQuery = z.infer<typeof listingListQuerySchema>;

export const createListingSchema = z.object({
  title: z.string().trim().min(3).max(80),
  priceMinor: z.number().int().min(MIN_PRICE_MINOR).max(MAX_PRICE_MINOR),
  /** From `POST /thrift/photo-upload-url`. */
  photoKey: z.string().min(1).max(300),
});
export type CreateListingInput = z.infer<typeof createListingSchema>;

export const listingCardSchema = z.object({
  id: z.uuid(),
  title: z.string(),
  priceMinor: z.number().int(),
  currency: z.string(),
  photoUrl: z.string(),
  status: z.enum(ListingStatus),
  createdAt: z.iso.datetime(),
});
export type ListingCard = z.infer<typeof listingCardSchema>;
export const listingPageSchema = pageSchema(listingCardSchema);

export const myListingSchema = listingCardSchema.extend({
  /** Why a moderator turned it down. */
  reviewNote: z.string().nullable(),
});
export const myListingPageSchema = pageSchema(myListingSchema);

export const listingDetailSchema = myListingSchema.extend({
  city: z.string(),
  seller: userSummarySchema,
  isMine: z.boolean(),
});
export type ListingDetail = z.infer<typeof listingDetailSchema>;
