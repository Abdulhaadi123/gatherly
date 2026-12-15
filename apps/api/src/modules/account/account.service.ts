import { Injectable, Logger, UnauthorizedException } from '@nestjs/common';
import { PrismaService } from '../../infrastructure/prisma/prisma.service.js';
import { ObjectStorage } from '../../infrastructure/storage/object-storage.js';
import { PasswordService } from '../auth/password.service.js';
import { TokenService } from '../auth/token.service.js';
import { UserStateService } from '../auth/user-state.service.js';

/** Account lifecycle: pause it (comes back on next sign-in) or delete it for good. */
@Injectable()
export class AccountService {
  private readonly logger = new Logger(AccountService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly passwords: PasswordService,
    private readonly tokens: TokenService,
    private readonly states: UserStateService,
    private readonly storage: ObjectStorage,
  ) {}

  /** "Deactivate temporarily": hidden and signed out; signing in again brings it back. */
  async deactivate(userId: string): Promise<void> {
    await this.prisma.user.updateMany({
      where: { id: userId, status: { in: ['ACTIVE', 'PENDING_APPROVAL'] } },
      data: { status: 'DEACTIVATED' },
    });
    await this.tokens.revokeAllSessions(userId);
    await this.states.invalidate(userId);
  }

  /**
   * "Delete account". Personal data is erased, not just hidden: the row stays only as an anonymous
   * shell so records other people depend on (events, payments, reports) keep their links.
   */
  async deleteAccount(userId: string, password: string): Promise<void> {
    const identity = await this.prisma.authIdentity.findFirst({
      where: { userId, provider: 'EMAIL' },
    });
    // Password accounts must prove it is really them (a stolen phone cannot wipe the account).
    if (identity?.passwordHash && !(await this.passwords.verify(identity.passwordHash, password))) {
      throw new UnauthorizedException({
        code: 'invalid_credentials',
        message: 'Your password is incorrect.',
      });
    }

    const photos = await this.prisma.userPhoto.findMany({
      where: { userId },
      select: { key: true },
    });
    // Sign out first: the session rows are deleted below, and a revoked session id is how in-flight tokens die.
    await this.tokens.revokeAllSessions(userId);
    await this.prisma.$transaction([
      this.prisma.user.update({
        where: { id: userId },
        data: {
          status: 'DELETED',
          deletedAt: new Date(),
          // Frees the address for a future signup, and keeps the unique column valid.
          email: `deleted+${userId}@deleted.invalid`,
          displayName: 'Deleted user',
          bio: null,
          university: null,
          workplace: null,
          dateOfBirth: null,
          gender: null,
          cityId: null,
          statusReason: null,
        },
        select: { id: true },
      }),
      this.prisma.authIdentity.deleteMany({ where: { userId } }),
      this.prisma.emailCode.deleteMany({ where: { userId } }),
      this.prisma.session.deleteMany({ where: { userId } }),
      this.prisma.device.deleteMany({ where: { userId } }),
      this.prisma.userPhoto.deleteMany({ where: { userId } }),
      this.prisma.userPrompt.deleteMany({ where: { userId } }),
      this.prisma.userSkill.deleteMany({ where: { userId } }),
      this.prisma.userInterest.deleteMany({ where: { userId } }),
      this.prisma.userSettings.deleteMany({ where: { userId } }),
      this.prisma.friendInvite.deleteMany({ where: { userId } }),
      this.prisma.profileChangeRequest.deleteMany({ where: { userId } }),
      this.prisma.notification.deleteMany({ where: { userId } }),
      this.prisma.savedItem.deleteMany({ where: { userId } }),
      this.prisma.connection.deleteMany({
        where: { OR: [{ requesterId: userId }, { addresseeId: userId }] },
      }),
      this.prisma.block.deleteMany({
        where: { OR: [{ blockerId: userId }, { blockedId: userId }] },
      }),
    ]);

    await this.states.invalidate(userId);
    // Files last, and best effort: a leftover object is harmless, a failed deletion request is not.
    await Promise.all(
      photos.map((p) =>
        this.storage
          .delete(p.key)
          .catch((error: unknown) =>
            this.logger.warn(`Could not delete ${p.key}: ${String(error)}`),
          ),
      ),
    );
  }
}
