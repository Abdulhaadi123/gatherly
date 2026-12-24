import {
  BadRequestException,
  HttpException,
  HttpStatus,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../../infrastructure/prisma/prisma.service.js';
import { BlocksService } from '../friends/blocks.service.js';
import { NEW_SCORES_A_DAY, type TrustSummary } from './trust.schemas.js';

const DAY_MS = 86_400_000;

/** Members score each other out of 5; the average on the person is their trust score. */
@Injectable()
export class TrustScoresService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly blocks: BlocksService,
  ) {}

  /** The score I gave this person, if any. */
  async mine(raterId: string, rateeId: string): Promise<number | null> {
    const row = await this.prisma.trustRating.findUnique({
      where: { raterId_rateeId: { raterId, rateeId } },
      select: { score: true },
    });
    return row?.score ?? null;
  }

  /** Gives or changes my score of somebody and works their average out again. */
  async rate(raterId: string, rateeId: string, score: number): Promise<TrustSummary> {
    if (raterId === rateeId)
      throw new BadRequestException({
        code: 'cannot_score_self',
        message: 'You cannot score yourself.',
      });
    const notFound = () =>
      new NotFoundException({ code: 'user_not_found', message: 'User not found.' });
    if (await this.blocks.isBlockedEitherWay(raterId, rateeId)) throw notFound();

    return this.prisma.$transaction(async (tx) => {
      // Both people are locked, always in the same order, so that neither the daily limit nor the
      // average can be raced by two requests at once.
      await tx.$queryRaw`SELECT 1 FROM "users" WHERE "id" IN (${raterId}::uuid, ${rateeId}::uuid)
        ORDER BY "id" FOR UPDATE`;
      const ratee = await tx.user.findFirst({
        where: { id: rateeId, status: 'ACTIVE' },
        select: { hostRatingCount: true },
      });
      if (!ratee) throw notFound();
      if (ratee.hostRatingCount > 0)
        throw new BadRequestException({
          code: 'scored_by_events',
          message: 'This host is scored by the people who come to their events.',
        });

      const pair = { raterId_rateeId: { raterId, rateeId } };
      const already = await tx.trustRating.count({ where: { raterId, rateeId } });
      if (already === 0) {
        const today = await tx.trustRating.count({
          where: { raterId, createdAt: { gt: new Date(Date.now() - DAY_MS) } },
        });
        if (today >= NEW_SCORES_A_DAY)
          throw new HttpException(
            {
              code: 'trust_limit_reached',
              message: `You can score up to ${NEW_SCORES_A_DAY} new people a day.`,
            },
            HttpStatus.TOO_MANY_REQUESTS,
          );
      }
      await tx.trustRating.upsert({
        where: pair,
        create: { raterId, rateeId, score },
        update: { score },
      });

      const total = await tx.trustRating.aggregate({
        where: { rateeId },
        _avg: { score: true },
        _count: { _all: true },
      });
      const average = Math.round((total._avg.score ?? 0) * 100) / 100;
      await tx.user.update({
        where: { id: rateeId },
        data: { trustScore: average, trustCount: total._count._all },
        select: { id: true },
      });
      return { average, count: total._count._all, mine: score, canRate: true };
    });
  }
}
