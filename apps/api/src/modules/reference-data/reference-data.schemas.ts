import { z } from 'zod';

export const citySchema = z.object({
  id: z.uuid(),
  name: z.string(),
  nameAr: z.string().nullable(),
  country: z.string(),
  latitude: z.number().nullable().describe("The city's centre, to find the nearest one"),
  longitude: z.number().nullable(),
});

export const skillSchema = z.object({
  id: z.uuid(),
  slug: z.string(),
  name: z.string().describe('Localised name'),
  category: z.string().nullable(),
  isFeatured: z.boolean(),
});

export const promptQuestionSchema = z.object({
  id: z.uuid(),
  text: z.string().describe('Localised sentence to complete'),
});

export const interestSchema = z.object({ id: z.uuid(), slug: z.string(), name: z.string() });

export const languageQuerySchema = z.object({ lang: z.enum(['en', 'ar']).default('en') });
