import { z } from 'zod';

export const gifQuerySchema = z.object({
  q: z.string().trim().max(50).default(''),
  offset: z.coerce.number().int().min(0).max(4999).default(0),
  limit: z.coerce.number().int().min(1).max(50).default(24),
});
export type GifQuery = z.infer<typeof gifQuerySchema>;

export const gifPageSchema = z.object({
  /** False: GIFs are not set up here, so the app does not offer them. */
  available: z.boolean(),
  items: z.array(
    z.object({
      id: z.string(),
      title: z.string(),
      url: z.string(),
      width: z.number().int(),
      height: z.number().int(),
    }),
  ),
  nextOffset: z.number().int().nullable(),
});
export type GifPage = z.infer<typeof gifPageSchema>;

/** A picture on Giphy's own servers. Any other address could follow or trick whoever sees it. */
export const gifUrlSchema = z
  .string()
  .max(300)
  .regex(/^https:\/\/(media\d*|i)\.giphy\.com\/[\w\-./]+\.(gif|webp)$/, 'Pick a GIF from the list');
