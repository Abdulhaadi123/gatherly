import { Injectable } from '@nestjs/common';
import { type Point, kilometresBetween } from '../../common/utils/geo.js';
import { ageOn, ageRange } from '../../common/utils/age.js';
import { PrismaService } from '../../infrastructure/prisma/prisma.service.js';
import { ObjectStorage } from '../../infrastructure/storage/object-storage.js';
import { paidUp } from './meet-plus.service.js';
import { TRIAL_MS } from './meet-travel.service.js';
import type { MeetCard } from './meet.schemas.js';

const RECENT_MS = 3 * 86_400_000;
/** Further than this from their city's centre counts as away from it. */
const AWAY_KM = 40;

/** Builds Meet cards for a handful of people with one query. */
@Injectable()
export class MeetCardsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: ObjectStorage,
  ) {}

  /** In the order of `ids`, with distances as `viewerId` may see them. */
  async cards(ids: string[], lang: 'en' | 'ar', viewerId?: string): Promise<MeetCard[]> {
    if (ids.length === 0) return [];
    const from = viewerId ? await this.sharedPosition(viewerId) : null;
    const users = await this.prisma.user.findMany({
      where: { id: { in: ids } },
      select: {
        id: true,
        displayName: true,
        dateOfBirth: true,
        bio: true,
        university: true,
        workplace: true,
        isPhotoVerified: true,
        lastActiveAt: true,
        settings: {
          select: { showActiveStatus: true, shareDistance: true, messagesBeforeMatch: true },
        },
        latitude: true,
        longitude: true,
        cityId: true,
        city: { select: { name: true, nameAr: true, latitude: true, longitude: true } },
        meetTravel: { select: { cityId: true, trialStartedAt: true } },
        subscriptions: { where: { plan: 'PREMIUM', ...paidUp() }, select: { id: true }, take: 1 },
        photos: {
          where: { status: 'APPROVED' },
          orderBy: [{ isMain: 'desc' }, { position: 'asc' }],
          select: { key: true },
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
    const pick = (en: string, ar: string | null) => (lang === 'ar' ? (ar ?? en) : en);
    const byId = new Map(
      await Promise.all(
        users.map(async (u) => {
          const card: MeetCard = {
            id: u.id,
            displayName: u.displayName,
            ageRange: u.dateOfBirth ? ageRange(ageOn(u.dateOfBirth)) : null,
            city: u.city ? pick(u.city.name, u.city.nameAr) : null,
            bio: u.bio,
            university: u.university,
            workplace: u.workplace,
            isPhotoVerified: u.isPhotoVerified,
            recentlyActive:
              (u.settings?.showActiveStatus ?? true) &&
              u.lastActiveAt !== null &&
              Date.now() - u.lastActiveAt.getTime() < RECENT_MS,
            distanceKm:
              from && u.settings?.shareDistance && u.latitude !== null && u.longitude !== null
                ? kilometresBetween(from, { latitude: u.latitude, longitude: u.longitude })
                : null,
            away: isAway(u),
            takesMessages: u.settings?.messagesBeforeMatch ?? true,
            photos: await Promise.all(u.photos.map((p) => this.storage.createDownloadUrl(p.key))),
            teach: u.skills
              .filter((s) => s.kind === 'TEACH')
              .map((s) => pick(s.skill.nameEn, s.skill.nameAr)),
            learn: u.skills
              .filter((s) => s.kind === 'LEARN')
              .map((s) => pick(s.skill.nameEn, s.skill.nameAr)),
            interests: u.interests.map((i) => pick(i.interest.nameEn, i.interest.nameAr)),
            prompts: u.prompts.map((p) => ({
              question: pick(p.question.textEn, p.question.textAr),
              answer: p.answer,
            })),
          };
          return [u.id, card] as const;
        }),
      ),
    );
    return ids.flatMap((id) => byId.get(id) ?? []);
  }

  private async sharedPosition(userId: string): Promise<Point | null> {
    const me = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { latitude: true, longitude: true, settings: { select: { shareDistance: true } } },
    });
    if (!me?.settings?.shareDistance || me.latitude === null || me.longitude === null) return null;
    return { latitude: me.latitude, longitude: me.longitude };
  }
}

interface Whereabouts {
  cityId: string | null;
  latitude: number | null;
  longitude: number | null;
  settings: { shareDistance: boolean } | null;
  city: { latitude: number | null; longitude: number | null } | null;
  meetTravel: { cityId: string | null; trialStartedAt: Date | null } | null;
  subscriptions: unknown[];
}

function isAway(u: Whereabouts): boolean {
  const travel = u.meetTravel;
  const travelling =
    travel?.cityId != null &&
    travel.cityId !== u.cityId &&
    (u.subscriptions.length > 0 ||
      (travel.trialStartedAt !== null && Date.now() - travel.trialStartedAt.getTime() < TRIAL_MS));
  if (travelling) return true;
  if (!u.settings?.shareDistance || u.latitude === null || u.longitude === null) return false;
  if (u.city?.latitude == null || u.city.longitude == null) return false;
  const home = { latitude: u.city.latitude, longitude: u.city.longitude };
  return kilometresBetween(home, { latitude: u.latitude, longitude: u.longitude }) > AWAY_KM;
}
