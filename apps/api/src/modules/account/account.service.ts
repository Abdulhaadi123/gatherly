import { Injectable, Logger, UnauthorizedException } from '@nestjs/common';
import { PrismaService } from '../../infrastructure/prisma/prisma.service.js';
import { ObjectStorage } from '../../infrastructure/storage/object-storage.js';
import { PasswordService } from '../auth/password.service.js';
import { TokenService } from '../auth/token.service.js';
import { UserStateService } from '../auth/user-state.service.js';
import { ConversationsService } from '../chat/conversations.service.js';
import { CircleMembershipService } from '../circles/membership.service.js';
import { removeReplies } from '../comments/comment-target.js';
import { EventsService } from '../events/events.service.js';
import { RegistrationsService } from '../events/registrations.service.js';
import { hostBalance } from '../payments/ledger.js';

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
    private readonly events: EventsService,
    private readonly registrations: RegistrationsService,
    private readonly circles: CircleMembershipService,
    private readonly conversations: ConversationsService,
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
    await this.erase(userId);
  }

  /** The deletion itself, for somebody who proved who they are: here, or to the team by mail. */
  async erase(userId: string): Promise<void> {
    // What other people count on is settled first. Each step can be repeated, so a deletion that fails
    // half way is finished by trying again.
    await this.events.cancelAllOf(userId);
    await this.registrations.giveUpAll(userId);
    await this.circles.leaveAll(userId);
    await this.conversations.leaveGroups(userId);
    await this.removeWritings(userId);
    // Money still owed to a host needs the account it goes to; otherwise that number is erased too.
    const { balanceMinor } = await hostBalance(this.prisma, userId);

    const photos = await this.prisma.userPhoto.findMany({
      where: { userId },
      select: { key: true, smallKey: true },
    });
    const checks = await this.prisma.faceVerification.findMany({
      where: { userId, frameKeys: { isEmpty: false } },
      select: { frameKeys: true },
    });
    const listings = await this.prisma.thriftListing.findMany({
      where: { sellerId: userId },
      select: { photoKey: true },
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
          latitude: null,
          longitude: null,
          lastActiveAt: null,
          statusReason: null,
          isPhotoVerified: false,
          photoVerifiedAt: null,
          trustScore: 0,
          trustCount: 0,
          hostRatingAvg: 0,
          hostRatingCount: 0,
        },
        select: { id: true },
      }),
      this.prisma.faceVerification.deleteMany({ where: { userId } }),
      this.prisma.appeal.deleteMany({ where: { userId } }),
      // What others thought of them goes; what they scored stays, anonymous like the rest.
      this.prisma.trustRating.deleteMany({ where: { rateeId: userId } }),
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
      this.prisma.thriftListing.deleteMany({ where: { sellerId: userId } }),
      ...(balanceMinor > 0
        ? []
        : [this.prisma.hostPayoutAccount.deleteMany({ where: { userId } })]),
      this.prisma.plan.updateMany({
        where: { authorId: userId, status: 'ACTIVE' },
        data: { status: 'CANCELLED' },
      }),
      this.prisma.planParticipant.deleteMany({ where: { userId } }),
      this.prisma.planTaggedFriend.deleteMany({ where: { userId } }),
      this.prisma.planSkip.deleteMany({ where: { userId } }),
      this.prisma.eventCoHost.deleteMany({ where: { userId } }),
      // Meet: who they liked, passed, looked at and matched with, and where they travelled.
      this.prisma.meetTravel.deleteMany({ where: { userId } }),
      this.prisma.meetSwipe.deleteMany({
        where: { OR: [{ swiperId: userId }, { targetId: userId }] },
      }),
      this.prisma.profileView.deleteMany({
        where: { OR: [{ viewerId: userId }, { viewedId: userId }] },
      }),
      this.prisma.match.deleteMany({ where: { OR: [{ userAId: userId }, { userBId: userId }] } }),
      this.prisma.communityInvite.deleteMany({
        where: { OR: [{ senderId: userId }, { receiverId: userId }] },
      }),
      this.prisma.connection.deleteMany({
        where: { OR: [{ requesterId: userId }, { addresseeId: userId }] },
      }),
      this.prisma.block.deleteMany({
        where: { OR: [{ blockerId: userId }, { blockedId: userId }] },
      }),
    ]);

    await this.states.invalidate(userId);
    // Files last, and best effort: a leftover object is harmless, a failed deletion request is not.
    const files = [
      ...photos.flatMap((p) => (p.smallKey ? [p.key, p.smallKey] : [p.key])),
      ...checks.flatMap((c) => c.frameKeys),
      ...listings.map((l) => l.photoKey),
    ];
    await Promise.all(
      files.map((key) =>
        this.storage
          .delete(key)
          .catch((error: unknown) => this.logger.warn(`Could not delete ${key}: ${String(error)}`)),
      ),
    );
  }

  /**
   * Posts and comments disappear now, and housekeeping erases them with everything else that was
   * deleted. Messages stay in other people's chats, without a name.
   */
  private async removeWritings(authorId: string): Promise<void> {
    const deletedAt = new Date();
    await this.prisma.post.updateMany({
      where: { authorId, deletedAt: null },
      data: { deletedAt },
    });
    const comments = await this.prisma.comment.findMany({
      where: { authorId, deletedAt: null },
      select: { id: true, postId: true, planId: true },
    });
    for (const { id, postId, planId } of comments) {
      await this.prisma.$transaction(async (tx) => {
        const { count } = await tx.comment.updateMany({
          where: { id, deletedAt: null },
          data: { deletedAt },
        });
        // A reply to an earlier one of these is gone, and counted out, already.
        if (count > 0) await removeReplies(tx, id, postId ? { postId } : { planId: planId! });
      });
    }
  }
}
