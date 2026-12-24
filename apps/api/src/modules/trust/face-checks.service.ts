import {
  BadRequestException,
  ConflictException,
  HttpException,
  HttpStatus,
  Injectable,
  Logger,
} from '@nestjs/common';
import { isUniqueViolation } from '../../common/prisma/errors.js';
import type { AllowedImageType } from '../../infrastructure/storage/object-storage.js';
import { ObjectStorage } from '../../infrastructure/storage/object-storage.js';
import { PrismaService } from '../../infrastructure/prisma/prisma.service.js';
import { PhotosService } from '../profile/photos.service.js';
import { ImageUploadsService } from '../uploads/image-uploads.service.js';
import { FACE_CHECKS_A_DAY, type FaceCheckState } from './trust.schemas.js';

const DAY_MS = 86_400_000;
const FOLDER = 'face-checks';
const PHOTO_CHANGED = 'Your main photo changed after the selfie was taken.';

/**
 * "Is that really you?": a selfie is compared with the main photo by a person in the back office.
 * The selfie is private and is deleted as soon as it has been looked at.
 */
@Injectable()
export class FaceChecksService {
  private readonly logger = new Logger(FaceChecksService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly uploads: ImageUploadsService,
    private readonly storage: ObjectStorage,
    private readonly photos: PhotosService,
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
        select: { status: true, reason: true, createdAt: true, photoId: true },
      }),
      this.photos.mainPhoto(userId),
    ]);
    const submittedAt = latest?.createdAt.toISOString() ?? null;
    if (user.isPhotoVerified) return { status: 'approved', reason: null, submittedAt };
    // A check about an old photo says nothing about the one shown now.
    if (!latest || latest.photoId !== main?.id)
      return { status: 'none', reason: null, submittedAt: null };
    if (latest.status === 'PENDING') return { status: 'pending', reason: null, submittedAt };
    if (latest.status === 'REJECTED')
      return { status: 'rejected', reason: latest.reason, submittedAt };
    return { status: 'none', reason: null, submittedAt: null };
  }

  createUpload(userId: string, contentType: AllowedImageType, sizeBytes: number) {
    return this.uploads.createTicket(userId, FOLDER, contentType, sizeBytes);
  }

  async submit(userId: string, key: string): Promise<FaceCheckState> {
    const selfie = await this.uploads.verify(userId, FOLDER, key);
    const [user, main, waiting, today] = await Promise.all([
      this.prisma.user.findUniqueOrThrow({
        where: { id: userId },
        select: { isPhotoVerified: true },
      }),
      this.photos.mainPhoto(userId),
      this.prisma.faceVerification.findFirst({
        where: { userId, status: 'PENDING' },
        select: { id: true, photoId: true, selfieKey: true },
      }),
      this.prisma.faceVerification.count({
        where: { userId, createdAt: { gt: new Date(Date.now() - DAY_MS) } },
      }),
    ]);

    const refuse = (error: HttpException) => {
      this.discard(selfie);
      return error;
    };
    if (user.isPhotoVerified)
      throw refuse(
        new ConflictException({
          code: 'photo_already_verified',
          message: 'Your photo is already verified.',
        }),
      );
    if (!main?.approved)
      throw refuse(
        new BadRequestException({ code: 'no_main_photo', message: 'Add a profile photo first.' }),
      );
    if (waiting && waiting.photoId === main.id)
      throw refuse(
        new ConflictException({
          code: 'check_pending',
          message: 'We are already looking at your selfie.',
        }),
      );
    if (today >= FACE_CHECKS_A_DAY)
      throw refuse(
        new HttpException(
          { code: 'face_check_limit', message: 'Please try again tomorrow.' },
          HttpStatus.TOO_MANY_REQUESTS,
        ),
      );

    try {
      await this.prisma.$transaction(async (tx) => {
        // The waiting one was about a photo they no longer show.
        if (waiting)
          await tx.faceVerification.update({
            where: { id: waiting.id },
            data: {
              status: 'REJECTED',
              reason: PHOTO_CHANGED,
              selfieKey: null,
              reviewedAt: new Date(),
            },
          });
        await tx.faceVerification.create({
          data: { userId, selfieKey: selfie, photoId: main.id },
        });
      });
    } catch (error) {
      // Only one check can wait at a time (a partial unique index).
      if (isUniqueViolation(error))
        throw refuse(
          new ConflictException({
            code: 'check_pending',
            message: 'We are already looking at your selfie.',
          }),
        );
      throw error;
    }
    if (waiting?.selfieKey) this.discard(waiting.selfieKey);
    return this.status(userId);
  }

  /** Removes a selfie that will not be looked at again. */
  discard(key: string): void {
    this.storage
      .delete(key)
      .catch((error: unknown) => this.logger.warn(`Could not delete ${key}: ${String(error)}`));
  }
}
