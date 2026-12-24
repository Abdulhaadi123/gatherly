import type { PrismaClient } from '../generated/prisma/client.js';
import { CITIES, INTERESTS, PROMPT_QUESTIONS, SKILLS } from './reference-data.js';

export interface SeedResult {
  cities: number;
  skills: number;
  prompts: number;
  interests: number;
}

/**
 * Inserts or refreshes reference data. Idempotent: running it twice changes nothing, and
 * editing a name or translation in `reference-data.ts` updates the existing row.
 */
export async function seedReferenceData(prisma: PrismaClient): Promise<SeedResult> {
  for (const city of CITIES) {
    await prisma.city.upsert({
      where: { country_name: { country: city.country, name: city.name } },
      update: { nameAr: city.nameAr, latitude: city.latitude, longitude: city.longitude },
      create: city,
    });
  }

  for (const skill of SKILLS) {
    await prisma.skill.upsert({
      where: { slug: skill.slug },
      update: {
        nameEn: skill.nameEn,
        nameAr: skill.nameAr,
        category: skill.category,
        isFeatured: skill.isFeatured ?? false,
      },
      create: { ...skill, isFeatured: skill.isFeatured ?? false },
    });
  }

  for (const interest of INTERESTS) {
    await prisma.interest.upsert({
      where: { slug: interest.slug },
      update: interest,
      create: interest,
    });
  }

  // Questions have no natural unique key: match on the English text.
  for (const [position, prompt] of PROMPT_QUESTIONS.entries()) {
    const existing = await prisma.promptQuestion.findFirst({
      where: { textEn: prompt.textEn },
      select: { id: true },
    });
    if (existing) {
      await prisma.promptQuestion.update({
        where: { id: existing.id },
        data: { textAr: prompt.textAr, position },
      });
    } else {
      await prisma.promptQuestion.create({ data: { ...prompt, position } });
    }
  }

  return {
    cities: CITIES.length,
    skills: SKILLS.length,
    prompts: PROMPT_QUESTIONS.length,
    interests: INTERESTS.length,
  };
}
