import { Injectable, NotFoundException } from '@nestjs/common';
import { randomCode } from '../../common/crypto/tokens.js';
import { isUniqueViolation } from '../../common/prisma/errors.js';
import type { Prisma } from '../../generated/prisma/client.js';
import { PrismaService } from '../../infrastructure/prisma/prisma.service.js';

const CODE_LENGTH = 8;
/** Someone who has just arrived cannot open the door for the next one yet. */
const MEMBER_FOR_MS = 7 * 86_400_000;

/**
 * "Invite one friend". Every member may let one person in without a moderator looking first. One
 * each, so a chain of strangers can only ever grow by one person at a time, a week apart.
 */
@Injectable()
export class ReferralsService {
  constructor(private readonly prisma: PrismaService) {}

  /** My code, made when I first ask for it. */
  async mine(userId: string) {
    const known = await this.prisma.referral.findUnique({
      where: { ownerId: userId },
      select: { code: true, usedById: true },
    });
    const { approvedAt } = await this.prisma.user.findUniqueOrThrow({
      where: { id: userId },
      select: { approvedAt: true },
    });
    const ready = approvedAt !== null && approvedAt.getTime() <= Date.now() - MEMBER_FOR_MS;
    return {
      code: ready ? (known?.code ?? (await this.make(userId))) : null,
      used: known !== null && known.usedById !== null,
      availableAt:
        ready || !approvedAt ? null : new Date(approvedAt.getTime() + MEMBER_FOR_MS).toISOString(),
    };
  }

  /** Uses a code up for `userId`, as part of finishing their sign-up. Returns whose it was. */
  async claim(tx: Prisma.TransactionClient, code: string, userId: string): Promise<string> {
    // One statement decides, so that two people with the same code cannot both get in.
    const [claimed] = await tx.referral.updateManyAndReturn({
      where: {
        code,
        usedById: null,
        ownerId: { not: userId },
        owner: {
          status: 'ACTIVE',
          approvedAt: { lte: new Date(Date.now() - MEMBER_FOR_MS) },
          OR: [{ mutedUntil: null }, { mutedUntil: { lt: new Date() } }],
        },
      },
      data: { usedById: userId, usedAt: new Date() },
      select: { ownerId: true },
    });
    if (!claimed)
      throw new NotFoundException({
        code: 'referral_not_found',
        message: 'This referral code is wrong or was already used.',
      });
    return claimed.ownerId;
  }

  private async make(ownerId: string): Promise<string> {
    for (let attempt = 0; attempt < 5; attempt += 1) {
      try {
        const { code } = await this.prisma.referral.upsert({
          where: { ownerId },
          update: {},
          create: { ownerId, code: randomCode(CODE_LENGTH) },
          select: { code: true },
        });
        return code;
      } catch (error) {
        if (!isUniqueViolation(error)) throw error; // somebody else's code: roll again
      }
    }
    throw new Error('Could not generate a unique referral code');
  }
}
