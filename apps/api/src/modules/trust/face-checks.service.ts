import { randomUUID } from 'node:crypto';
import {
  BadRequestException,
  ConflictException,
  HttpException,
  HttpStatus,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { isUniqueViolation } from '../../common/prisma/errors.js';
import type { FaceCheckProblem } from '../../generated/prisma/enums.js';
import type { Prisma } from '../../generated/prisma/client.js';
import { CacheService } from '../../infrastructure/cache/cache.service.js';
import { PrismaService } from '../../infrastructure/prisma/prisma.service.js';
import { ObjectStorage } from '../../infrastructure/storage/object-storage.js';
import { NotificationsService } from '../notifications/notifications.service.js';
import { PhotosService } from '../profile/photos.service.js';
import { ImageUploadsService } from '../uploads/image-uploads.service.js';
import { FaceComparerService } from './face-comparer.service.js';
import { type FaceMove, type FaceVerdict, newMoves } from './face-rules.js';
import { FACE_CHECKS_A_DAY, type FaceCheckStart, type FaceCheckState } from './trust.schemas.js';

const DAY_MS = 86_400_000;
const FOLDER = 'face-checks';
/** From "start" to the last picture sent; the prompts themselves take ten seconds. */
const TIME_SECONDS = 180;
const PHOTO_CHANGED = 'Your main photo changed after the check was made.';

const startedKey = (userId: string) => `face-check:started:${userId}`;
interface Started {
  id: string;
  moves: FaceMove[];
  keys: string[];
}

interface Decision {
  /** Nobody when our own server decided. */
  adminId?: string;
  distance?: number | null;
  /** Writes down who did it, in the same transaction. */
  record?: (tx: Prisma.TransactionClient, userId: string) => PromiseLike<unknown>;
}

/**
 * "Is that really you?": pictures taken while the person follows a few prompts are compared with the
 * main photo, by our own server and, when that is not sure, by a person in the back office. The
 * pictures are private and are deleted as soon as the check is decided.
 */
@Injectable()
export class FaceChecksService {
  private readonly logger = new Logger(FaceChecksService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly cache: CacheService,
    private readonly uploads: ImageUploadsService,
    private readonly storage: ObjectStorage,
    private readonly photos: PhotosService,
    private readonly notifications: NotificationsService,
    private readonly comparer: FaceComparerService,
  ) {}

  async status(userId: string): Promise<FaceCheckState> {
    const [user, latest, main] = await Promise.all([
      this.prisma.user.findUniqueOrThrow({
        where: { id: userId },
        select: { isPhotoVerified: true },
      }),
      this.prisma.faceVerification.findFirst({
        where: { userId },
        orderBy: { createdAt: 'desc' },
        select: {
          id: true,
          status: true,
          reason: true,
          problem: true,
          createdAt: true,
          photoId: true,
        },
      }),
      this.photos.mainPhoto(userId),
    ]);
    const answer = { reason: null, problem: null };
    const submittedAt = latest?.createdAt.toISOString() ?? null;
    if (user.isPhotoVerified) return { ...answer, status: 'approved', submittedAt };
    // A check about an old photo says nothing about the one shown now.
    if (!latest || latest.photoId !== main?.id || latest.status === 'APPROVED')
      return { ...answer, status: 'none', submittedAt: null };
    if (latest.status === 'REJECTED')
      return { status: 'rejected', reason: latest.reason, problem: latest.problem, submittedAt };
    const reading = await this.comparer.isReading(latest.id);
    return { ...answer, status: reading ? 'checking' : 'pending', submittedAt };
  }

  /** The prompts to follow, new every time, and a place for the picture of each. */
  async start(userId: string): Promise<FaceCheckStart> {
    await this.assertAllowed(userId);
    const moves = newMoves();
    const uploads = await Promise.all(
      moves.map(() => this.uploads.createTicket(userId, FOLDER, 'image/jpeg', 0)),
    );
    const started: Started = { id: randomUUID(), moves, keys: uploads.map(({ key }) => key) };
    await this.cache.setJson(startedKey(userId), started, TIME_SECONDS);
    return { id: started.id, moves, uploads, expiresInSeconds: TIME_SECONDS };
  }

  /** All pictures are uploaded: compare them. The answer follows within seconds (see `status`). */
  async submit(userId: string, id: string): Promise<FaceCheckState> {
    const started = await this.cache.getJson<Started>(startedKey(userId));
    if (started?.id !== id)
      throw new ConflictException({
        code: 'face_check_expired',
        message: 'That took too long. Please start again.',
      });
    // Used once: the same pictures cannot be sent again.
    await this.cache.del(startedKey(userId));
    const { moves, keys } = started;
    try {
      const { main, waiting } = await this.assertAllowed(userId);
      await Promise.all(keys.map((key) => this.uploads.verify(userId, FOLDER, key)));
      const check = await this.prisma.$transaction(async (tx) => {
        // The waiting one was about a photo they no longer show.
        if (waiting)
          await tx.faceVerification.update({
            where: { id: waiting.id },
            data: {
              status: 'REJECTED',
              reason: PHOTO_CHANGED,
              automatic: true,
              frameKeys: [],
              reviewedAt: new Date(),
            },
          });
        return tx.faceVerification.create({
          data: { userId, frameKeys: keys, photoId: main.id },
          select: { id: true },
        });
      });
      if (waiting) this.discard(waiting.frameKeys);
      if (!(await this.wasTurnedDown(userId)))
        await this.comparer.begin(
          { id: check.id, moves, frameKeys: keys, photoKey: main.key },
          (verdict) => this.settle(check.id, verdict),
        );
    } catch (error) {
      this.discard(keys);
      // Only one check can wait at a time (a partial unique index).
      throw isUniqueViolation(error) ? this.alreadyWaiting() : error;
    }
    return this.status(userId);
  }

  /**
   * Same person: the verified tick goes on their profile. False when the main photo is no longer the
   * one that was compared; the check is closed then.
   */
  async approve(id: string, by: Decision): Promise<boolean> {
    const check = await this.pending(id);
    const approved = await this.prisma.$transaction(async (tx) => {
      // The lock makes a change of main photo happen wholly before or wholly after this.
      await tx.$queryRaw`SELECT 1 FROM "users" WHERE "id" = ${check.userId}::uuid FOR UPDATE`;
      const main = await tx.userPhoto.findFirst({
        where: { userId: check.userId, isMain: true },
        select: { id: true },
      });
      if (main?.id !== check.photoId) return false;
      await this.decide(tx, id, { status: 'APPROVED' }, by);
      await tx.user.update({
        where: { id: check.userId },
        data: { isPhotoVerified: true, photoVerifiedAt: new Date() },
        select: { id: true },
      });
      await by.record?.(tx, check.userId);
      return true;
    });
    if (!approved) {
      await this.reject(id, {}, { reason: PHOTO_CHANGED });
      return false;
    }
    this.discard(check.frameKeys);
    await this.notifications.notifySafely(check.userId, {
      type: 'photo_verified',
      data: { route: '/profile' },
    });
    return true;
  }

  /** Turned down, with words from a person or with what went wrong while the pictures were taken. */
  async reject(
    id: string,
    by: Decision,
    why: { reason: string } | { problem: FaceCheckProblem },
  ): Promise<void> {
    const check = await this.pending(id);
    await this.prisma.$transaction(async (tx) => {
      await this.decide(tx, id, { status: 'REJECTED', ...why }, by);
      await by.record?.(tx, check.userId);
    });
    this.discard(check.frameKeys);
    // Somebody whose pictures did not work out is still looking at the screen that says so.
    if ('reason' in why)
      await this.notifications.notifySafely(check.userId, {
        type: 'photo_verification_rejected',
        body: why.reason,
        data: { route: '/verify' },
      });
  }

  /** A tick that should not be there comes off. They read why, and can ask for it again. */
  async withdraw(userId: string, by: Decision & { adminId: string }, reason: string) {
    await this.prisma.$transaction(async (tx) => {
      const ticked = await tx.user.updateMany({
        where: { id: userId, isPhotoVerified: true },
        data: { isPhotoVerified: false, photoVerifiedAt: null },
      });
      if (ticked.count === 0)
        throw new ConflictException({
          code: 'not_verified',
          message: 'They have no verified tick.',
        });
      const main = await tx.userPhoto.findFirst({
        where: { userId, isMain: true },
        select: { id: true },
      });
      await tx.faceVerification.create({
        data: {
          userId,
          photoId: main?.id,
          status: 'REJECTED',
          reason,
          reviewedById: by.adminId,
          reviewedAt: new Date(),
        },
        select: { id: true },
      });
      await by.record?.(tx, userId);
    });
    await this.notifications.notifySafely(userId, {
      type: 'photo_verification_rejected',
      body: reason,
      data: { route: '/verify' },
    });
  }

  // ── Internals ──────────────────────────────────────────────────────────────────

  /** Once a person has said no, our server does not overrule them: people decide until one says yes. */
  private async wasTurnedDown(userId: string): Promise<boolean> {
    const last = await this.prisma.faceVerification.findFirst({
      where: { userId, automatic: false, status: { not: 'PENDING' } },
      orderBy: { createdAt: 'desc' },
      select: { status: true },
    });
    return last?.status === 'REJECTED';
  }

  /** What our own server made of it. When it is not sure, a person finds the check in the queue. */
  private async settle(id: string, verdict: FaceVerdict): Promise<void> {
    if (verdict.result === 'same') await this.approve(id, { distance: verdict.distance });
    else if (verdict.result === 'again') await this.reject(id, {}, { problem: verdict.problem });
    else
      await this.prisma.faceVerification.updateMany({
        where: { id, status: 'PENDING' },
        data: { distance: verdict.distance },
      });
  }

  private async assertAllowed(userId: string) {
    const [user, main, waiting, today] = await Promise.all([
      this.prisma.user.findUniqueOrThrow({
        where: { id: userId },
        select: { isPhotoVerified: true },
      }),
      this.photos.mainPhoto(userId),
      this.prisma.faceVerification.findFirst({
        where: { userId, status: 'PENDING' },
        select: { id: true, photoId: true, frameKeys: true },
      }),
      this.prisma.faceVerification.count({
        where: { userId, createdAt: { gt: new Date(Date.now() - DAY_MS) } },
      }),
    ]);
    if (user.isPhotoVerified)
      throw new ConflictException({
        code: 'photo_already_verified',
        message: 'Your photo is already verified.',
      });
    if (!main?.approved)
      throw new BadRequestException({
        code: 'no_main_photo',
        message: 'Add a profile photo first.',
      });
    if (waiting?.photoId === main.id) throw this.alreadyWaiting();
    if (today >= FACE_CHECKS_A_DAY)
      throw new HttpException(
        { code: 'face_check_limit', message: 'Please try again tomorrow.' },
        HttpStatus.TOO_MANY_REQUESTS,
      );
    return { main, waiting };
  }

  private async pending(id: string) {
    const check = await this.prisma.faceVerification.findUnique({
      where: { id },
      select: { userId: true, photoId: true, frameKeys: true, status: true },
    });
    if (!check)
      throw new NotFoundException({ code: 'check_not_found', message: 'Check not found.' });
    if (check.status !== 'PENDING') throw this.alreadyDecided();
    return check;
  }

  private async decide(
    tx: Prisma.TransactionClient,
    id: string,
    to: { status: 'APPROVED' | 'REJECTED'; reason?: string; problem?: FaceCheckProblem },
    by: Decision,
  ): Promise<void> {
    // Decided once, even if two moderators click, or our server answers, at the same moment.
    const decided = await tx.faceVerification.updateMany({
      where: { id, status: 'PENDING' },
      data: {
        ...to,
        automatic: !by.adminId,
        reviewedById: by.adminId ?? null,
        reviewedAt: new Date(),
        frameKeys: [],
        ...(by.distance === undefined ? {} : { distance: by.distance }),
      },
    });
    if (decided.count === 0) throw this.alreadyDecided();
  }

  /** Removes pictures that will not be looked at again. */
  private discard(keys: string[]): void {
    for (const key of keys)
      this.storage
        .delete(key)
        .catch((error: unknown) => this.logger.warn(`Could not delete ${key}: ${String(error)}`));
  }

  private alreadyWaiting() {
    return new ConflictException({
      code: 'check_pending',
      message: 'We are already looking at your pictures.',
    });
  }

  private alreadyDecided() {
    return new ConflictException({
      code: 'already_decided',
      message: 'Somebody has already decided this.',
    });
  }
}
