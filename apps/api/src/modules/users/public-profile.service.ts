import { Injectable, NotFoundException } from '@nestjs/common';
import { z } from 'zod';
import { ageOn, ageRange } from '../../common/utils/age.js';
import { trustOf } from '../../common/utils/trust.js';
import { BadgeKind, GameType } from '../../generated/prisma/enums.js';
import { PrismaService } from '../../infrastructure/prisma/prisma.service.js';
import { ObjectStorage } from '../../infrastructure/storage/object-storage.js';
import { BadgesService } from '../badges/badges.service.js';
import { ledCircleSchema } from '../circles/circles.schemas.js';
import { CirclesService } from '../circles/circles.service.js';
import { EventsService } from '../events/events.service.js';
import { BlocksService } from '../friends/blocks.service.js';
import { ConnectionsService } from '../friends/connections.service.js';
import { relationshipSchema } from '../friends/friends.schemas.js';
import { LeaderboardsService } from '../games/leaderboards.service.js';
import { ProfileViewsService } from '../meet/profile-views.service.js';
import { TrustScoresService } from '../trust/trust-scores.service.js';
import { trustSummarySchema } from '../trust/trust.schemas.js';

/** A host this well rated, by at least this many people, is shown as top-rated. */
const TOP_HOST = { average: 4.5, ratings: 3 } as const;
/** In the order the profile shows them. */
export const PROFILE_BADGES = [
  'moderator',
  'community_admin',
  'ranking',
  'verified_host',
  'top_rated_host',
  'founding_member',
  'social_starter',
] as const;
export type ProfileBadge = (typeof PROFILE_BADGES)[number];
const KEPT = {
  MODERATOR: 'moderator',
  FOUNDING_MEMBER: 'founding_member',
  SOCIAL_STARTER: 'social_starter',
} as const satisfies Record<BadgeKind, ProfileBadge>;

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
  /** What other members think of them, and what I said. */
  trust: trustSummarySchema,
  badges: z.array(z.enum(PROFILE_BADGES)),
  /** The circle named on the admin badge. */
  adminOf: z.string().nullable(),
  /** The circles they run, the biggest first. */
  leads: z.array(ledCircleSchema),
  /** The best place held on a game's leaderboard in their country, when it is among the first three. */
  ranking: z.object({ type: z.enum(GameType), rank: z.number().int() }).nullable(),
  hostRating: z.object({ average: z.number(), count: z.number().int() }),
  memberSince: z.iso.datetime(),
  relationship: relationshipSchema,
});
export type PublicProfile = z.infer<typeof publicProfileSchema>;

const notFound = () =>
  new NotFoundException({ code: 'user_not_found', message: 'User not found.' });

/** What other people see when they open someone's profile. Private fields are never selected. */
@Injectable()
export class PublicProfileService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: ObjectStorage,
    private readonly blocks: BlocksService,
    private readonly connections: ConnectionsService,
    private readonly views: ProfileViewsService,
    private readonly scores: TrustScoresService,
    private readonly events: EventsService,
    private readonly circles: CirclesService,
    private readonly leaderboards: LeaderboardsService,
    private readonly kept: BadgesService,
  ) {}

  private async isHidden(viewerId: string, userId: string): Promise<boolean> {
    return viewerId !== userId && this.blocks.isBlockedEitherWay(viewerId, userId);
  }

  /** The same answer as opening the profile gives, for the lists that hang from it. */
  async assertVisible(viewerId: string, userId: string): Promise<void> {
    const [hidden, active] = await Promise.all([
      this.isHidden(viewerId, userId),
      this.prisma.user.count({ where: { id: userId, status: 'ACTIVE' } }),
    ]);
    if (hidden || active === 0) throw notFound();
  }

  async get(viewerId: string, userId: string, lang: 'en' | 'ar' = 'en'): Promise<PublicProfile> {
    if (await this.isHidden(viewerId, userId)) throw notFound();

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
        trustCount: true,
        hostRatingAvg: true,
        hostRatingCount: true,
        createdAt: true,
        city: { select: { name: true, nameAr: true, country: true } },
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
    await this.views.record(viewerId, userId);

    const { fromEvents, ...score } = trustOf(user);
    const canRate = viewerId !== userId && !fromEvents;
    const [mine, hasHosted, adminOf, leads, ranking, kept] = await Promise.all([
      canRate ? this.scores.mine(viewerId, userId) : null,
      user.isPhotoVerified ? this.events.hasHosted(userId) : false,
      this.circles.adminOf(viewerId, userId),
      this.circles.ledBy(viewerId, userId),
      this.leaderboards.ranking(userId, user.city?.country ?? null),
      this.kept.of(userId),
    ]);
    const has = new Set<ProfileBadge>(kept.map((kind) => KEPT[kind]));
    if (hasHosted) has.add('verified_host');
    if (user.hostRatingCount >= TOP_HOST.ratings && Number(user.hostRatingAvg) >= TOP_HOST.average)
      has.add('top_rated_host');
    if (adminOf) has.add('community_admin');
    if (ranking) has.add('ranking');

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
      trust: { ...score, mine, canRate },
      badges: PROFILE_BADGES.filter((badge) => has.has(badge)),
      adminOf,
      leads,
      ranking,
      hostRating: { average: Number(user.hostRatingAvg), count: user.hostRatingCount },
      memberSince: user.createdAt.toISOString(),
      relationship:
        viewerId === userId
          ? { state: 'none', connectionId: null }
          : await this.connections.relationship(viewerId, userId),
    };
  }
}
