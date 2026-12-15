import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { isUniqueViolation } from '../../common/prisma/errors.js';
import { PrismaService } from '../../infrastructure/prisma/prisma.service.js';

/** Reports about people feed the admin moderation queue (Phase 1 admin). */
@Injectable()
export class ReportsService {
  constructor(private readonly prisma: PrismaService) {}

  async reportUser(
    reporterId: string,
    targetId: string,
    reason: string,
    details?: string,
  ): Promise<void> {
    if (reporterId === targetId)
      throw new BadRequestException({
        code: 'cannot_report_self',
        message: 'You cannot report yourself.',
      });
    const target = await this.prisma.user.findFirst({
      where: { id: targetId, status: { not: 'DELETED' } },
      select: { id: true },
    });
    if (!target)
      throw new NotFoundException({ code: 'user_not_found', message: 'User not found.' });

    try {
      await this.prisma.report.create({
        data: { reporterId, targetType: 'USER', targetId, reason, details: details || null },
      });
    } catch (error) {
      // A partial unique index allows one OPEN report per reporter and target.
      if (isUniqueViolation(error)) {
        throw new ConflictException({
          code: 'already_reported',
          message: 'You already reported this person. Our team is looking at it.',
        });
      }
      throw error;
    }
  }
}
