import { Injectable } from '@nestjs/common';
import { z } from 'zod';
import { ageOn, ageRange } from '../../common/utils/age.js';
import { PrismaService } from '../../infrastructure/prisma/prisma.service.js';
import { ObjectStorage } from '../../infrastructure/storage/object-storage.js';

/** The small card every list shows for a person: name, main photo, city. Never private fields. */
export const userSummarySchema = z.object({
  id: z.uuid(),
  displayName: z.string(),
  /** Their main photo as a small square. */
  photoUrl: z.string().nullable(),
  city: z.string().nullable(),
  ageRange: z.string().nullable(),
  isPhotoVerified: z.boolean(),
  /** Let in during the last two weeks: posts and chats say "New here" next to the name. */
  isNew: z.boolean(),
});
export type UserSummary = z.infer<typeof userSummarySchema>;

interface Row {
  id: string;
  displayName: string;
  dateOfBirth: Date | null;
  isPhotoVerified: boolean;
  isNew: boolean;
  city: string | null;
  photoKey: string | null;
}

/**
 * Builds person cards for many users with ONE query (plus signing a handful of URLs), so a list of
 * 50 friends costs the same as a list of 1. Other modules call this instead of loading users themselves.
 */
@Injectable()
export class UserSummaryService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: ObjectStorage,
  ) {}

  async summaries(ids: string[]): Promise<Map<string, UserSummary>> {
    const unique = [...new Set(ids)];
    const result = new Map<string, UserSummary>();
    if (unique.length === 0) return result;

    // In SQL, because nearly every page asks this: Prisma would send three statements for it.
    // Only an approved main photo is ever shown to other people.
    const users = await this.prisma.$queryRaw<Row[]>`
      SELECT u."id", u."displayName", u."dateOfBirth", u."isPhotoVerified", c."name" AS "city",
        COALESCE(u."approvedAt" > now() - interval '14 days', false) AS "isNew",
        (SELECT COALESCE(p."smallKey", p."key") FROM "user_photos" p
         WHERE p."userId" = u."id" AND p."isMain" AND p."status" = 'APPROVED' LIMIT 1) AS "photoKey"
      FROM "users" u LEFT JOIN "cities" c ON c."id" = u."cityId"
      WHERE u."id" = ANY(${unique}::uuid[]) AND u."status" IN ('ACTIVE', 'PENDING_APPROVAL')`;

    await Promise.all(
      users.map(async (u) => {
        result.set(u.id, {
          id: u.id,
          displayName: u.displayName,
          photoUrl: u.photoKey ? await this.storage.createDownloadUrl(u.photoKey) : null,
          city: u.city,
          ageRange: u.dateOfBirth ? ageRange(ageOn(u.dateOfBirth)) : null,
          isPhotoVerified: u.isPhotoVerified,
          isNew: u.isNew,
        });
      }),
    );
    return result;
  }
}
