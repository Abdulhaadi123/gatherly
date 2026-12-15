/**
 * Loads reference data (cities, skills, prompts, interests) into the configured database.
 * Run with:  pnpm --filter @gatherly/api db:seed   (needs DATABASE_URL). Safe to run repeatedly.
 */
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../generated/prisma/client.js';
import { seedReferenceData } from '../seed/seed.js';

const url = process.env.DATABASE_URL;
if (!url) throw new Error('DATABASE_URL is required');

const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: url, max: 2 }) });
try {
  const result = await seedReferenceData(prisma);
  console.log('Seeded reference data:', result);
} finally {
  await prisma.$disconnect();
}
