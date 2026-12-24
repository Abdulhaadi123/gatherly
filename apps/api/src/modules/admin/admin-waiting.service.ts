import { Injectable } from '@nestjs/common';
import { z } from 'zod';
import type { AdminRole } from '../../generated/prisma/enums.js';
import { PrismaService } from '../../infrastructure/prisma/prisma.service.js';

const count = z.number().int().nullable();
export const waitingSchema = z.object({
  profiles: count,
  circles: count,
  listings: count,
  changeRequests: count,
  reports: count,
  faceChecks: count,
  appeals: count,
  payments: count,
  refunds: count,
});
export type Waiting = z.infer<typeof waitingSchema>;

/** Who works on which queue. The queue's own routes enforce the same roles. */
const WORKERS: Record<keyof Waiting, readonly AdminRole[]> = {
  profiles: ['ADMIN', 'MODERATOR'],
  circles: ['ADMIN', 'MODERATOR'],
  listings: ['ADMIN', 'MODERATOR'],
  changeRequests: ['ADMIN', 'SUPPORT'],
  reports: ['ADMIN', 'MODERATOR'],
  faceChecks: ['ADMIN', 'MODERATOR'],
  appeals: ['ADMIN'],
  payments: ['ADMIN', 'FINANCE'],
  refunds: ['ADMIN', 'FINANCE'],
};

/** How much work waits in each review queue. Every count is answered from a (status, ...) index. */
@Injectable()
export class AdminWaitingService {
  constructor(private readonly prisma: PrismaService) {}

  /** `null` for a queue this role does not work on. */
  async waiting(role: AdminRole): Promise<Waiting> {
    const { prisma } = this;
    const pending = { where: { status: 'PENDING' } } as const;
    const counts: Record<keyof Waiting, () => Promise<number>> = {
      // People still filling in the sign-up steps are not waiting for anybody.
      profiles: () =>
        prisma.user.count({
          where: { status: 'PENDING_APPROVAL', onboardingCompletedAt: { not: null } },
        }),
      circles: () => prisma.community.count(pending),
      listings: () => prisma.thriftListing.count(pending),
      changeRequests: () => prisma.profileChangeRequest.count(pending),
      reports: () => prisma.report.count({ where: { status: 'OPEN' } }),
      faceChecks: () => prisma.faceVerification.count(pending),
      appeals: () => prisma.appeal.count(pending),
      payments: () => prisma.payment.count({ where: { status: 'SUBMITTED' } }),
      // Approved ones still have to be paid out.
      refunds: () =>
        prisma.refundRequest.count({ where: { status: { in: ['OPEN', 'APPROVED'] } } }),
    };
    const entries = await Promise.all(
      Object.entries(counts).map(async ([queue, ask]) => {
        const mine = role === 'SUPER_ADMIN' || WORKERS[queue as keyof Waiting].includes(role);
        return [queue, mine ? await ask() : null] as const;
      }),
    );
    return Object.fromEntries(entries) as Waiting;
  }
}
