import {
  BadRequestException,
  ConflictException,
  Injectable,
  UnprocessableEntityException,
} from '@nestjs/common';
import { PrismaService } from '../../infrastructure/prisma/prisma.service.js';
import { ObjectStorage } from '../../infrastructure/storage/object-storage.js';
import { UserStateService } from '../auth/user-state.service.js';
import { BadgesService } from '../badges/badges.service.js';
import { LoungeService } from '../lounge/lounge.service.js';
import { ReferralsService } from '../referrals/referrals.service.js';
import { computeCompletion } from './profile-completion.js';
import { type MeRow, meInclude, toMe } from './profile.mapper.js';
import type { MeDto, UpdateProfileInput } from './profile.schemas.js';

@Injectable()
export class ProfileService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: ObjectStorage,
    private readonly states: UserStateService,
    private readonly referrals: ReferralsService,
    private readonly lounge: LoungeService,
    private readonly badges: BadgesService,
  ) {}

  async getMe(userId: string): Promise<MeDto> {
    return toMe(await this.loadMe(userId), this.storage);
  }

  /**
   * "Finish onboarding": the person sends the profile for review. A profile is only reviewable with a
   * birthday, a gender, a city and at least one photo, so those are checked here, on the server
   * (the app only guides). Calling it again is harmless. With a member's referral code nobody has
   * to review it first.
   */
  async completeOnboarding(userId: string, referralCode?: string): Promise<MeDto> {
    const user = await this.prisma.user.findUniqueOrThrow({
      where: { id: userId },
      select: {
        dateOfBirth: true,
        gender: true,
        cityId: true,
        onboardingCompletedAt: true,
        _count: { select: { photos: true } },
      },
    });
    if (!user.onboardingCompletedAt) {
      const missing = [
        ...(user.dateOfBirth ? [] : ['dateOfBirth']),
        ...(user.gender ? [] : ['gender']),
        ...(user.cityId ? [] : ['city']),
        ...(user._count.photos > 0 ? [] : ['photo']),
      ];
      if (missing.length > 0)
        throw new UnprocessableEntityException({
          code: 'onboarding_incomplete',
          message: 'Add your birthday, gender, city and a photo first.',
          details: { missing },
        });
      if (referralCode) await this.enterWithCode(userId, referralCode);
      else
        await this.prisma.user.update({
          where: { id: userId },
          data: { onboardingCompletedAt: new Date() },
          select: { id: true },
        });
    }
    return this.getMe(userId);
  }

  /** A member vouches for this person: they are in at once, and nobody else is with that code. */
  private async enterWithCode(userId: string, code: string): Promise<void> {
    const now = new Date();
    await this.prisma.$transaction(async (tx) => {
      const entered = await tx.user.updateMany({
        where: { id: userId, status: 'PENDING_APPROVAL', onboardingCompletedAt: null },
        data: { status: 'ACTIVE', onboardingCompletedAt: now, approvedAt: now, statusReason: null },
      });
      if (entered.count === 0) return; // a second tap: they are in already
      await this.referrals.claim(tx, code, userId);
      await tx.userPhoto.updateMany({
        where: { userId, status: 'PENDING' },
        data: { status: 'APPROVED' },
      });
      await this.badges.welcome(userId, tx);
    });
    await this.states.invalidate(userId);
    await this.lounge.settle(userId);
  }

  async updateMe(userId: string, input: UpdateProfileInput): Promise<MeDto> {
    const current = await this.prisma.user.findUniqueOrThrow({
      where: { id: userId },
      select: {
        status: true,
        displayName: true,
        onboardingCompletedAt: true,
        gender: true,
        dateOfBirth: true,
        cityId: true,
      },
    });

    // A name is checked by a moderator: once they may be reading it, it changes only through them.
    if (
      input.displayName &&
      input.displayName !== current.displayName &&
      (current.status !== 'PENDING_APPROVAL' || current.onboardingCompletedAt)
    ) {
      throw new ConflictException({
        code: 'name_locked',
        message: 'Request a name change instead.',
      });
    }

    // Birthday and gender are set once; after that only support can change them (age and safety rules).
    if (input.dateOfBirth && current.dateOfBirth) {
      throw new ConflictException({
        code: 'birthday_locked',
        message: 'Your birthday cannot be changed. Contact support.',
      });
    }
    if (input.gender && current.gender && input.gender !== current.gender) {
      throw new ConflictException({
        code: 'gender_locked',
        message: 'Request a gender change instead.',
      });
    }
    if (input.cityId) {
      const city = await this.prisma.city.findFirst({
        where: { id: input.cityId, isActive: true },
        select: { id: true },
      });
      if (!city)
        throw new BadRequestException({
          code: 'unknown_city',
          message: 'Choose a city from the list.',
        });
    }

    await this.prisma.user.update({
      where: { id: userId },
      data: {
        displayName: input.displayName,
        bio: input.bio,
        university: input.university,
        workplace: input.workplace,
        cityId: input.cityId,
        gender: input.gender,
        language: input.language,
        dateOfBirth: input.dateOfBirth ? new Date(`${input.dateOfBirth}T00:00:00Z`) : undefined,
      },
      select: { id: true },
    });
    if (input.cityId && input.cityId !== current.cityId) await this.lounge.settle(userId);
    await this.recomputeCompletion(userId);
    return this.getMe(userId);
  }

  async replaceSkills(userId: string, teach: string[], learn: string[]): Promise<MeDto> {
    const all = [...teach, ...learn];
    await this.assertAllExist('skill', all);
    await this.prisma.$transaction([
      this.prisma.userSkill.deleteMany({ where: { userId } }),
      this.prisma.userSkill.createMany({
        data: [
          ...teach.map((skillId, position) => ({
            userId,
            skillId,
            kind: 'TEACH' as const,
            position,
          })),
          ...learn.map((skillId, position) => ({
            userId,
            skillId,
            kind: 'LEARN' as const,
            position,
          })),
        ],
      }),
    ]);
    await this.recomputeCompletion(userId);
    return this.getMe(userId);
  }

  async replaceInterests(userId: string, interestIds: string[]): Promise<MeDto> {
    await this.assertAllExist('interest', interestIds);
    await this.prisma.$transaction([
      this.prisma.userInterest.deleteMany({ where: { userId } }),
      this.prisma.userInterest.createMany({
        data: interestIds.map((interestId) => ({ userId, interestId })),
      }),
    ]);
    await this.recomputeCompletion(userId);
    return this.getMe(userId);
  }

  async replacePrompts(
    userId: string,
    answers: Array<{ questionId: string; answer: string }>,
  ): Promise<MeDto> {
    const found = await this.prisma.promptQuestion.count({
      where: { id: { in: answers.map((a) => a.questionId) }, isActive: true },
    });
    if (found !== answers.length)
      throw new BadRequestException({
        code: 'unknown_question',
        message: 'Choose questions from the list.',
      });

    await this.prisma.$transaction([
      this.prisma.userPrompt.deleteMany({ where: { userId } }),
      this.prisma.userPrompt.createMany({
        data: answers.map((a, position) => ({
          userId,
          questionId: a.questionId,
          answer: a.answer,
          position,
        })),
      }),
    ]);
    return this.getMe(userId);
  }

  /** Keeps the stored percentage in step with what is actually on the profile. */
  async recomputeCompletion(userId: string): Promise<void> {
    const [user, mainPhotos, skills, prompts, interests] = await Promise.all([
      this.prisma.user.findUniqueOrThrow({
        where: { id: userId },
        select: { bio: true, cityId: true, dateOfBirth: true, university: true, workplace: true },
      }),
      this.prisma.userPhoto.count({ where: { userId, isMain: true } }),
      this.prisma.userSkill.groupBy({ by: ['kind'], where: { userId }, _count: { _all: true } }),
      this.prisma.userPrompt.count({ where: { userId } }),
      this.prisma.userInterest.count({ where: { userId } }),
    ]);
    const count = (kind: 'TEACH' | 'LEARN') =>
      skills.find((s) => s.kind === kind)?._count._all ?? 0;
    const { percent } = computeCompletion({
      ...user,
      hasMainPhoto: mainPhotos > 0,
      teachCount: count('TEACH'),
      learnCount: count('LEARN'),
      promptCount: prompts,
      interestCount: interests,
    });
    await this.prisma.user.update({
      where: { id: userId },
      data: { profileCompletion: percent },
      select: { id: true },
    });
  }

  private loadMe(userId: string): Promise<MeRow> {
    return this.prisma.user.findUniqueOrThrow({ where: { id: userId }, include: meInclude() });
  }

  private async assertAllExist(kind: 'skill' | 'interest', ids: string[]): Promise<void> {
    const unique = [...new Set(ids)];
    if (unique.length === 0) return;
    const found =
      kind === 'skill'
        ? await this.prisma.skill.count({ where: { id: { in: unique } } })
        : await this.prisma.interest.count({ where: { id: { in: unique } } });
    if (found !== unique.length) {
      throw new BadRequestException({
        code: `unknown_${kind}`,
        message: `One of the ${kind}s does not exist.`,
      });
    }
  }
}
