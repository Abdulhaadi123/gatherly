import { Injectable, NotFoundException } from '@nestjs/common';
import { z } from 'zod';
import { ageOn, ageRange } from '../../common/utils/age.js';
import { PrismaService } from '../../infrastructure/prisma/prisma.service.js';
import { ObjectStorage } from '../../infrastructure/storage/object-storage.js';
import { BlocksService } from '../friends/blocks.service.js';
import { ConnectionsService } from '../friends/connections.service.js';
import { relationshipSchema } from '../friends/friends.schemas.js';

export const publicProfileSchema = z.object({
  id: z.uuid(),
  displayName: z.string(),
  /** Five-year window, never the exact age. */
  ageRange: z.string().nullable(),
  city: z.string().nullable(),
  bio: z.string().nullable(),
  university: z.string().nullable(),
  workplace: z.string().nullable(),
  photos: z.array(z.object({ id: z.uuid(), url: z.string(), isMain: z.boolean() })),
  teach: z.array(z.string()),
  learn: z.array(z.string()),
  interests: z.array(z.string()),
  prompts: z.array(z.object({ question: z.string(), answer: z.string() })),
  isPhotoVerified: z.boolean(),
  trustScore: z.number(),
  hostRating: z.object({ average: z.number(), count: z.number().int() }),
  memberSince: z.iso.datetime(),
  relationship: relationshipSchema,
});
export type PublicProfile = z.infer<typeof publicProfileSchema>;

/** What other people see when they open someone's profile. Private fields are never selected. */
@Injectable()
export class PublicProfileService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: ObjectStorage,
    private readonly blocks: BlocksService,
    private readonly connections: ConnectionsService,
  ) {}

  async get(viewerId: string, userId: string, lang: 'en' | 'ar' = 'en'): Promise<PublicProfile> {
    const notFound = () =>
      new NotFoundException({ code: 'user_not_found', message: 'User not found.' });
    if (viewerId !== userId && (await this.blocks.isBlockedEitherWay(viewerId, userId)))
      throw notFound();

    // `select` (not `include`) so email, birthday, gender and status can never leak into this response.
    const user = await this.prisma.user.findFirst({
      where: { id: userId, status: 'ACTIVE' },
      select: {
        id: true,
        displayName: true,
        dateOfBirth: true,
        bio: true,
        university: true,
        workplace: true,
        isPhotoVerified: true,
        trustScore: true,
        hostRatingAvg: true,
        hostRatingCount: true,
        createdAt: true,
        city: { select: { name: true, nameAr: true } },
        photos: {
          where: { status: 'APPROVED' },
          orderBy: { position: 'asc' },
          select: { id: true, key: true, isMain: true },
        },
        skills: {
          orderBy: { position: 'asc' },
          select: { kind: true, skill: { select: { nameEn: true, nameAr: true } } },
        },
        interests: { select: { interest: { select: { nameEn: true, nameAr: true } } } },
        prompts: {
          orderBy: { position: 'asc' },
          select: { answer: true, question: { select: { textEn: true, textAr: true } } },
        },
      },
    });
    if (!user) throw notFound();

    const pick = (en: string, ar: string | null) => (lang === 'ar' ? (ar ?? en) : en);
    const photos = await Promise.all(
      user.photos.map(async (p) => ({
        id: p.id,
        url: await this.storage.createDownloadUrl(p.key),
        isMain: p.isMain,
      })),
    );

    return {
      id: user.id,
      displayName: user.displayName,
      ageRange: user.dateOfBirth ? ageRange(ageOn(user.dateOfBirth)) : null,
      city: user.city ? pick(user.city.name, user.city.nameAr) : null,
      bio: user.bio,
      university: user.university,
      workplace: user.workplace,
      photos,
      teach: user.skills
        .filter((s) => s.kind === 'TEACH')
        .map((s) => pick(s.skill.nameEn, s.skill.nameAr)),
      learn: user.skills
        .filter((s) => s.kind === 'LEARN')
        .map((s) => pick(s.skill.nameEn, s.skill.nameAr)),
      interests: user.interests.map((i) => pick(i.interest.nameEn, i.interest.nameAr)),
      prompts: user.prompts.map((p) => ({
        question: pick(p.question.textEn, p.question.textAr),
        answer: p.answer,
      })),
      isPhotoVerified: user.isPhotoVerified,
      trustScore: Number(user.trustScore),
      hostRating: { average: Number(user.hostRatingAvg), count: user.hostRatingCount },
      memberSince: user.createdAt.toISOString(),
      relationship:
        viewerId === userId
          ? { state: 'none', connectionId: null }
          : await this.connections.relationship(viewerId, userId),
    };
  }
}
