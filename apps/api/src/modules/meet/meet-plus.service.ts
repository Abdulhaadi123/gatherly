import { ConflictException, ForbiddenException, Injectable } from '@nestjs/common';
import { isUniqueViolation } from '../../common/prisma/errors.js';
import type { Prisma } from '../../generated/prisma/client.js';
import { PrismaService } from '../../infrastructure/prisma/prisma.service.js';
import type { MeetStatus, StartBoostInput } from './meet.schemas.js';

export const BOOST_HOURS = 12;
const AUDIENCE = { everyone: 'EVERYONE', women: 'WOMEN', men: 'MEN' } as const;
const PLAN_NAME = { WEEKLY: 'weekly', MONTHLY: 'monthly', PREMIUM: 'premium' } as const;
/** When someone holds more than one, the richest counts. */
const RANK = { WEEKLY: 0, MONTHLY: 1, PREMIUM: 2 } as const;

/** A subscription that is paid up right now. */
export const paidUp = (): Prisma.SubscriptionWhereInput => ({
  status: { in: ['ACTIVE', 'GRACE'] },
  expiresAt: { gt: new Date() },
});

/** What someone has paid for: the plans and boosts. The stores are the source of truth. */
@Injectable()
export class MeetPlusService {
  constructor(private readonly prisma: PrismaService) {}

  async plusOf(userId: string): Promise<MeetStatus['plus']> {
    const best = await this.bestPlan(userId);
    if (!best) return null;
    return {
      plan: PLAN_NAME[best.plan],
      expiresAt: best.expiresAt.toISOString(),
      // Who liked me is not part of the weekly plan.
      seesLikedYou: best.plan !== 'WEEKLY',
    };
  }

  async boostOf(userId: string): Promise<Pick<MeetStatus, 'boost' | 'boostReady'>> {
    const [running, next] = await Promise.all([
      this.prisma.meetBoost.findFirst({
        where: { userId, endsAt: { gt: new Date() } },
        select: { endsAt: true, impressions: true, likesGained: true, passesGained: true },
      }),
      this.nextBoost(userId),
    ]);
    return {
      boost: running ? { ...running, endsAt: running.endsAt.toISOString() } : null,
      boostReady: next !== null,
    };
  }

  /** Spend a boost: 12 hours near the top of the chosen people's decks. */
  async startBoost(userId: string, input: StartBoostInput): Promise<void> {
    const running = await this.prisma.meetBoost.count({
      where: { userId, endsAt: { gt: new Date() } },
    });
    if (running > 0)
      throw new ConflictException({
        code: 'boost_running',
        message: 'Your profile is already boosted.',
      });
    const source = await this.nextBoost(userId);
    if (!source)
      throw new ForbiddenException({ code: 'boost_not_paid', message: 'Buy a boost first.' });
    const startsAt = new Date();
    try {
      await this.prisma.meetBoost.create({
        data: {
          userId,
          audience: AUDIENCE[input.audience],
          minAge: input.minAge,
          maxAge: input.maxAge,
          startsAt,
          endsAt: new Date(startsAt.getTime() + BOOST_HOURS * 3_600_000),
          ...source,
        },
      });
    } catch (error) {
      // Pressed twice at once: the unique column let one in.
      if (!isUniqueViolation(error)) throw error;
    }
  }

  private async bestPlan(userId: string) {
    const held = await this.prisma.subscription.findMany({
      where: { userId, ...paidUp() },
      select: { id: true, plan: true, expiresAt: true },
      orderBy: { expiresAt: 'desc' },
      take: 5,
    });
    return held.sort((a, b) => RANK[b.plan] - RANK[a.plan])[0] ?? null;
  }

  /** The one that comes with this Premium month first, because it lapses; then a bought one. */
  private async nextBoost(
    userId: string,
  ): Promise<{ includedWith: string } | { paymentId: string } | null> {
    const plan = await this.bestPlan(userId);
    if (plan?.plan === 'PREMIUM') {
      const includedWith = `${plan.id}:${plan.expiresAt.toISOString()}`;
      const used = await this.prisma.meetBoost.count({ where: { includedWith } });
      if (used === 0) return { includedWith };
    }
    const spent = await this.prisma.meetBoost.findMany({
      where: { userId, paymentId: { not: null } },
      select: { paymentId: true },
    });
    const payment = await this.prisma.payment.findFirst({
      where: {
        userId,
        purpose: 'PROFILE_BOOST',
        status: 'VERIFIED',
        id: { notIn: spent.map((b) => b.paymentId!) },
      },
      select: { id: true },
      orderBy: { createdAt: 'asc' },
    });
    return payment ? { paymentId: payment.id } : null;
  }
}
