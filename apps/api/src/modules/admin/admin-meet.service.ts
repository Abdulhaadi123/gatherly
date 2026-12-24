import { randomUUID } from 'node:crypto';
import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { type CursorQuery, cursorArgs, toPage } from '../../common/pagination/pagination.js';
import { PrismaService } from '../../infrastructure/prisma/prisma.service.js';
import { BOOST_HOURS } from '../meet/meet-plus.service.js';
import type { AdminGrantInput } from './admin-meet.schemas.js';
import { AuditService } from './audit.service.js';

/** Marks a row an admin made, where a store would have put its own id. */
const GRANTED = 'admin:';
const DAYS = { weekly: 7, monthly: 30, premium: 30 } as const;
const PLAN = { weekly: 'WEEKLY', monthly: 'MONTHLY', premium: 'PREMIUM' } as const;

/** Meet plans and boosts: what was bought, and giving either away for support or testing. */
@Injectable()
export class AdminMeetService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async subscriptions(query: CursorQuery) {
    const rows = await this.prisma.subscription.findMany({
      include: { user: { select: { id: true, displayName: true, email: true } } },
      ...cursorArgs(query),
    });
    return toPage(rows, query.limit, (s) => ({
      id: s.id,
      user: s.user,
      plan: s.plan,
      store: s.store,
      status: s.status,
      autoRenew: s.autoRenew,
      granted: s.storeTransactionId.startsWith(GRANTED),
      expiresAt: s.expiresAt.toISOString(),
      createdAt: s.createdAt.toISOString(),
    }));
  }

  async boosts(query: CursorQuery) {
    const rows = await this.prisma.meetBoost.findMany({
      include: { user: { select: { id: true, displayName: true, email: true } } },
      ...cursorArgs(query),
    });
    return toPage(rows, query.limit, (b) => ({
      id: b.id,
      user: b.user,
      audience: b.audience,
      minAge: b.minAge,
      maxAge: b.maxAge,
      startsAt: b.startsAt.toISOString(),
      endsAt: b.endsAt.toISOString(),
      impressions: b.impressions,
      likesGained: b.likesGained,
      passesGained: b.passesGained,
      // Neither bought on its own nor part of a Premium month.
      granted: b.paymentId === null && b.includedWith === null,
    }));
  }

  async grant(
    actor: { adminId: string; ip?: string },
    input: AdminGrantInput,
  ): Promise<{ id: string }> {
    const user = await this.prisma.user.findFirst({
      where: { email: input.email.toLowerCase(), status: 'ACTIVE' },
      select: { id: true },
    });
    if (!user) throw new NotFoundException({ code: 'user_not_found', message: 'User not found.' });
    if (input.grant === 'boost') {
      const running = await this.prisma.meetBoost.count({
        where: { userId: user.id, endsAt: { gt: new Date() } },
      });
      if (running > 0)
        throw new ConflictException({
          code: 'boost_running',
          message: 'Their profile is already boosted.',
        });
    }

    return this.prisma.$transaction(async (tx) => {
      const now = new Date();
      // A gift is not a payment: nothing goes into the money tables for it.
      const made =
        input.grant === 'boost'
          ? await tx.meetBoost.create({
              data: {
                userId: user.id,
                startsAt: now,
                endsAt: new Date(now.getTime() + BOOST_HOURS * 3_600_000),
              },
              select: { id: true },
            })
          : await tx.subscription.create({
              data: {
                userId: user.id,
                plan: PLAN[input.grant],
                store: 'GOOGLE_PLAY',
                storeTransactionId: `${GRANTED}${randomUUID()}`,
                autoRenew: false,
                startsAt: now,
                expiresAt: new Date(now.getTime() + DAYS[input.grant] * 86_400_000),
              },
              select: { id: true },
            });
      await this.audit.entry(
        {
          adminId: actor.adminId,
          ip: actor.ip,
          action: `meet.grant_${input.grant}`,
          entityType: 'user',
          entityId: user.id,
          metadata: { reason: input.reason },
        },
        tx,
      );
      return { id: made.id };
    });
  }
}
