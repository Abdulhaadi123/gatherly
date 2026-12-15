import { Injectable } from '@nestjs/common';
import { z } from 'zod';
import { ageOn, ageRange } from '../../common/utils/age.js';
import { PrismaService } from '../../infrastructure/prisma/prisma.service.js';
import { ObjectStorage } from '../../infrastructure/storage/object-storage.js';

/** The small card every list shows for a person: name, main photo, city. Never private fields. */
export const userSummarySchema = z.object({
  id: z.uuid(),
  displayName: z.string(),
  photoUrl: z.string().nullable(),
  city: z.string().nullable(),
  ageRange: z.string().nullable(),
  isPhotoVerified: z.boolean(),
});
export type UserSummary = z.infer<typeof userSummarySchema>;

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

    const users = await this.prisma.user.findMany({
      where: { id: { in: unique }, status: { in: ['ACTIVE', 'PENDING_APPROVAL'] } },
      select: {
        id: true,
        displayName: true,
        dateOfBirth: true,
        isPhotoVerified: true,
        language: true,
        city: { select: { name: true, nameAr: true } },
        // Only an approved main photo is ever shown to other people.
        photos: { where: { isMain: true, status: 'APPROVED' }, select: { key: true }, take: 1 },
      },
    });

    await Promise.all(
      users.map(async (u) => {
        const key = u.photos[0]?.key;
        result.set(u.id, {
          id: u.id,
          displayName: u.displayName,
          photoUrl: key ? await this.storage.createDownloadUrl(key) : null,
          city: u.city?.name ?? null,
          ageRange: u.dateOfBirth ? ageRange(ageOn(u.dateOfBirth)) : null,
          isPhotoVerified: u.isPhotoVerified,
        });
      }),
    );
    return result;
  }
}
