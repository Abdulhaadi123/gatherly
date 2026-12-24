import { z } from 'zod';
import { pageSchema } from '../../common/pagination/pagination.js';

export const PROMO_FOLDER = 'promo-pictures';
export const SPONSOR_FOLDER = 'sponsor-logos';
/** The bank details under "Help Gatherly grow", written by the admins. */
export const SUPPORT_KEY = 'support_instructions';

/** A screen of the app ("/events/123") or a web page. Nothing else may be opened from a card. */
export const linkSchema = z
  .string()
  .trim()
  .max(500)
  .refine((link) => /^\/(?!\/)/.test(link) || /^https:\/\/[^\s/]+\.[^\s]+$/.test(link), {
    message: 'Use a screen of the app ("/events/...") or an https:// address',
  });

export const promoSchema = z.object({
  id: z.uuid(),
  title: z.string(),
  body: z.string().nullable(),
  imageUrl: z.string().nullable(),
  link: z.string().nullable(),
  endsAt: z.iso.datetime(),
});
export const promoPageSchema = pageSchema(promoSchema);

export const supportSchema = z.object({
  /** How to send money towards advertising. Null: we are not collecting any. */
  instructions: z.string().nullable(),
  sponsors: z.array(
    z.object({
      id: z.uuid(),
      name: z.string(),
      logoUrl: z.string().nullable(),
      link: z.string().nullable(),
    }),
  ),
});
