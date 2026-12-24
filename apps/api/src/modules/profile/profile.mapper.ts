import { ageOn, ageRange } from '../../common/utils/age.js';
import { trustOf } from '../../common/utils/trust.js';
import type { Prisma } from '../../generated/prisma/client.js';
import type { ObjectStorage } from '../../infrastructure/storage/object-storage.js';
import { computeCompletion } from './profile-completion.js';
import type { MeDto } from './profile.schemas.js';

/** Everything `GET /me` needs, loaded in one query graph. A function because "has happened" means "before now". */
export const meInclude = (now = new Date()) =>
  ({
    city: { select: { id: true, name: true, nameAr: true } },
    photos: { orderBy: { position: 'asc' } },
    skills: { include: { skill: true }, orderBy: { position: 'asc' } },
    interests: { include: { interest: true } },
    prompts: { include: { question: true }, orderBy: { position: 'asc' } },
    changeRequests: { where: { status: 'PENDING' }, select: { field: true } },
    _count: {
      select: {
        plans: true,
        communityMemberships: { where: { status: 'ACTIVE' } },
        planParticipants: { where: { status: 'JOINED', plan: { expiresAt: { lt: now } } } },
        registrations: {
          where: {
            status: { in: ['CONFIRMED', 'ATTENDED'] },
            event: { endsAt: { lt: now }, status: { not: 'CANCELLED' } },
          },
        },
      },
    },
  }) satisfies Prisma.UserInclude;

export type MeRow = Prisma.UserGetPayload<{ include: ReturnType<typeof meInclude> }>;

const ref = (id: string, slug: string, name: string) => ({ id, slug, name });

/** Row -> response. The only place a database user becomes something a client sees. */
export async function toMe(row: MeRow, storage: ObjectStorage): Promise<MeDto> {
  const photos = await Promise.all(
    row.photos.map(async (p) => ({
      id: p.id,
      url: await storage.createDownloadUrl(p.key),
      position: p.position,
      isMain: p.isMain,
      status: p.status,
    })),
  );
  const lang = row.language === 'ar' ? 'ar' : 'en';
  const skillName = (s: { nameEn: string; nameAr: string | null }) =>
    lang === 'ar' ? (s.nameAr ?? s.nameEn) : s.nameEn;

  const completion = computeCompletion({
    hasMainPhoto: row.photos.some((p) => p.isMain),
    bio: row.bio,
    cityId: row.cityId,
    dateOfBirth: row.dateOfBirth,
    teachCount: row.skills.filter((s) => s.kind === 'TEACH').length,
    learnCount: row.skills.filter((s) => s.kind === 'LEARN').length,
    promptCount: row.prompts.length,
    university: row.university,
    workplace: row.workplace,
    interestCount: row.interests.length,
  });

  const trust = trustOf(row);
  return {
    id: row.id,
    email: row.email,
    displayName: row.displayName,
    status: row.status,
    emailVerified: row.emailVerifiedAt !== null,
    onboardingCompleted: row.onboardingCompletedAt !== null,
    language: lang,
    bio: row.bio,
    university: row.university,
    workplace: row.workplace,
    city: row.city,
    dateOfBirth: row.dateOfBirth ? row.dateOfBirth.toISOString().slice(0, 10) : null,
    ageRange: row.dateOfBirth ? ageRange(ageOn(row.dateOfBirth)) : null,
    gender: row.gender,
    photos,
    teach: row.skills
      .filter((s) => s.kind === 'TEACH')
      .map((s) => ref(s.skill.id, s.skill.slug, skillName(s.skill))),
    learn: row.skills
      .filter((s) => s.kind === 'LEARN')
      .map((s) => ref(s.skill.id, s.skill.slug, skillName(s.skill))),
    interests: row.interests.map((i) =>
      ref(
        i.interest.id,
        i.interest.slug,
        lang === 'ar' ? (i.interest.nameAr ?? i.interest.nameEn) : i.interest.nameEn,
      ),
    ),
    prompts: row.prompts.map((p) => ({
      questionId: p.questionId,
      question: lang === 'ar' ? (p.question.textAr ?? p.question.textEn) : p.question.textEn,
      answer: p.answer,
      position: p.position,
    })),
    completion: { percent: completion.percent, nextStep: completion.nextStep },
    stats: {
      meetups: row._count.planParticipants + row._count.registrations,
      plansCreated: row._count.plans,
      circles: row._count.communityMemberships,
    },
    memberSince: row.createdAt.toISOString(),
    trustScore: trust.average,
    trustCount: trust.count,
    isPhotoVerified: row.isPhotoVerified,
    hostRating: { average: Number(row.hostRatingAvg), count: row.hostRatingCount },
    pendingChangeRequests: row.changeRequests.map((r) => r.field),
    lastApprovalNote: row.status === 'PENDING_APPROVAL' ? row.statusReason : null,
  };
}
