import { ConflictException, Injectable } from '@nestjs/common';
import { isUniqueViolation } from '../../common/prisma/errors.js';
import { PrismaService } from '../../infrastructure/prisma/prisma.service.js';
import { AuthService } from '../auth/auth.service.js';

/** A suspended or banned person cannot sign in, so they prove who they are with the appeal itself. */
@Injectable()
export class AppealsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auth: AuthService,
  ) {}

  async submit(input: { email: string; password: string; message: string }, ip: string) {
    const user = await this.auth.checkPassword(input.email, input.password, ip);
    if (user.status !== 'SUSPENDED' && user.status !== 'BANNED')
      throw new ConflictException({
        code: 'nothing_to_appeal',
        message: 'This account is not suspended or removed.',
      });
    try {
      await this.prisma.appeal.create({ data: { userId: user.id, message: input.message } });
    } catch (error) {
      // One appeal waits at a time (a partial unique index).
      if (isUniqueViolation(error))
        throw new ConflictException({
          code: 'appeal_pending',
          message: 'We already have your appeal and will answer by email.',
        });
      throw error;
    }
  }
}
