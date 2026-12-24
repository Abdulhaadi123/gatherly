import { z } from 'zod';
import { pageSchema } from '../../common/pagination/pagination.js';
import { ALLOWED_IMAGE_TYPES } from '../../infrastructure/storage/object-storage.js';
import { linkSchema } from '../growth/growth.schemas.js';

/** Null: everywhere. */
const cityId = z.uuid().nullable();
const city = z.string().nullable();
const imageKey = z.string().min(10).max(300);

export const adminPictureUploadSchema = z.object({
  kind: z.enum(['promo', 'sponsor']),
  contentType: z.enum(ALLOWED_IMAGE_TYPES),
  sizeBytes: z.number().int().positive(),
});

// ── Promos ──────────────────────────────────────────────────────────────────────────
export const createPromoSchema = z
  .object({
    title: z.string().trim().min(3).max(80),
    body: z.string().trim().max(500).optional(),
    imageKey: imageKey.optional(),
    link: linkSchema.optional(),
    cityId,
    startsAt: z.iso.datetime(),
    endsAt: z.iso.datetime(),
  })
  .refine((promo) => promo.startsAt < promo.endsAt, {
    message: 'It has to end after it begins',
    path: ['endsAt'],
  });
export type CreatePromoInput = z.infer<typeof createPromoSchema>;
export const switchSchema = z.object({ isActive: z.boolean() });
export const adminPromoPageSchema = pageSchema(
  z.object({
    id: z.uuid(),
    title: z.string(),
    body: z.string().nullable(),
    imageUrl: z.string().nullable(),
    link: z.string().nullable(),
    city,
    startsAt: z.iso.datetime(),
    endsAt: z.iso.datetime(),
    isActive: z.boolean(),
  }),
);

// ── Campaigns ───────────────────────────────────────────────────────────────────────
export const createCampaignSchema = z.object({
  /** For the admins only. */
  name: z.string().trim().min(3).max(80),
  title: z.string().trim().min(3).max(60),
  body: z.string().trim().min(3).max(200),
  /** The screen it opens. */
  route: linkSchema.refine((link) => link.startsWith('/'), 'Use a screen of the app').optional(),
  cityId,
  /** Now, when left out. */
  scheduledFor: z.iso.datetime().optional(),
});
export type CreateCampaignInput = z.infer<typeof createCampaignSchema>;
export const adminCampaignPageSchema = pageSchema(
  z.object({
    id: z.uuid(),
    type: z.string(),
    name: z.string(),
    title: z.string().nullable(),
    body: z.string().nullable(),
    route: z.string().nullable(),
    city,
    status: z.enum(['SCHEDULED', 'SENDING', 'SENT', 'CANCELLED']),
    scheduledFor: z.iso.datetime(),
    sentCount: z.number().int(),
  }),
);

// ── "Help Gatherly grow" ────────────────────────────────────────────────────────────
export const createSponsorSchema = z.object({
  name: z.string().trim().min(2).max(80),
  logoKey: imageKey.optional(),
  link: linkSchema.optional(),
  cityId,
});
export type CreateSponsorInput = z.infer<typeof createSponsorSchema>;
export const adminSupportSchema = z.object({
  instructions: z.string(),
  sponsors: z.array(
    z.object({
      id: z.uuid(),
      name: z.string(),
      logoUrl: z.string().nullable(),
      link: z.string().nullable(),
      city,
      isActive: z.boolean(),
    }),
  ),
});
/** Empty: the page collects no money. */
export const supportInstructionsSchema = z.object({
  instructions: z.string().trim().max(2000),
});

export const createdSchema = z.object({ id: z.uuid() });
