import { randomUUID } from 'node:crypto';
import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { isUniqueViolation } from '../../common/prisma/errors.js';
import type { Env } from '../../config/env.schema.js';
import { PrismaService } from '../../infrastructure/prisma/prisma.service.js';
import {
  ALLOWED_IMAGE_TYPES,
  type AllowedImageType,
  EXTENSION_BY_TYPE,
  ObjectStorage,
  type UploadTicket,
} from '../../infrastructure/storage/object-storage.js';
import { ProfileService } from './profile.service.js';
import type { MeDto } from './profile.schemas.js';

export const MAX_PHOTOS = 6;

const photoPrefix = (userId: string) => `users/${userId}/photos/`;

@Injectable()
export class PhotosService {
  private readonly logger = new Logger(PhotosService.name);
  private readonly maxBytes: number;

  constructor(
    config: ConfigService<Env, true>,
    private readonly prisma: PrismaService,
    private readonly storage: ObjectStorage,
    private readonly profile: ProfileService,
  ) {
    this.maxBytes = config.get('MAX_UPLOAD_BYTES', { infer: true });
  }

  /** The photo shown first, and whether a moderator has let it through. */
  async mainPhoto(userId: string): Promise<{ id: string; approved: boolean } | null> {
    const photo = await this.prisma.userPhoto.findFirst({
      where: { userId, isMain: true },
      select: { id: true, status: true },
    });
    return photo ? { id: photo.id, approved: photo.status === 'APPROVED' } : null;
  }

  /** Step 1: a signed, single-use upload slot. The phone sends the picture straight to storage. */
  async createUploadTicket(
    userId: string,
    contentType: AllowedImageType,
    sizeBytes: number,
  ): Promise<UploadTicket> {
    if (sizeBytes > this.maxBytes) {
      throw new BadRequestException({
        code: 'photo_too_large',
        message: `Photos can be up to ${Math.floor(this.maxBytes / 1_000_000)} MB.`,
      });
    }
    if ((await this.prisma.userPhoto.count({ where: { userId } })) >= MAX_PHOTOS) {
      throw new ConflictException({
        code: 'photo_limit',
        message: `You can add up to ${MAX_PHOTOS} photos.`,
      });
    }
    const key = `${photoPrefix(userId)}${randomUUID()}.${EXTENSION_BY_TYPE[contentType]}`;
    return this.storage.createUpload({ key, contentType, maxBytes: this.maxBytes });
  }

  /** Step 2: after uploading, the app registers the photo. The server checks the file really is there. */
  async register(userId: string, key: string): Promise<MeDto> {
    // The key must be inside this user's own folder: nobody can claim someone else's file.
    if (!key.startsWith(photoPrefix(userId)) || key.includes('..')) {
      throw new BadRequestException({
        code: 'invalid_photo_key',
        message: 'This photo does not belong to you.',
      });
    }
    const existing = await this.prisma.userPhoto.findFirst({
      where: { userId, key },
      select: { id: true },
    });
    if (existing) return this.profile.getMe(userId); // retrying a lost response is safe

    const object = await this.storage.head(key);
    if (!object)
      throw new BadRequestException({
        code: 'photo_not_uploaded',
        message: 'Upload the photo first.',
      });
    if (
      object.size > this.maxBytes ||
      !ALLOWED_IMAGE_TYPES.includes(object.contentType as AllowedImageType)
    ) {
      await this.storage.delete(key);
      throw new BadRequestException({
        code: 'invalid_photo',
        message: 'Use a JPEG, PNG or WebP image within the size limit.',
      });
    }

    const user = await this.prisma.user.findUniqueOrThrow({
      where: { id: userId },
      select: { status: true },
    });
    // Retry on a slot race: two uploads finishing together may both pick the same free position.
    for (let attempt = 0; attempt < 3; attempt += 1) {
      try {
        await this.prisma.$transaction(async (tx) => {
          const taken = await tx.userPhoto.findMany({
            where: { userId },
            select: { position: true, isMain: true },
          });
          if (taken.length >= MAX_PHOTOS)
            throw new ConflictException({
              code: 'photo_limit',
              message: `You can add up to ${MAX_PHOTOS} photos.`,
            });
          const position =
            Array.from({ length: MAX_PHOTOS }, (_, i) => i).find(
              (i) => !taken.some((t) => t.position === i),
            ) ?? 0;
          await tx.userPhoto.create({
            data: {
              userId,
              key,
              position,
              isMain: !taken.some((t) => t.isMain),
              // Before the profile is approved a human reviews everything together; afterwards photos go live.
              status: user.status === 'PENDING_APPROVAL' ? 'PENDING' : 'APPROVED',
            },
          });
        });
        break;
      } catch (error) {
        if (!isUniqueViolation(error) || attempt === 2) throw error;
      }
    }
    await this.profile.recomputeCompletion(userId);
    return this.profile.getMe(userId);
  }

  /** Makes a photo the main one. Changing the main photo removes the verified tick (face check is redone). */
  async setMain(userId: string, photoId: string): Promise<MeDto> {
    const photo = await this.prisma.userPhoto.findFirst({
      where: { id: photoId, userId },
      select: { id: true, isMain: true },
    });
    if (!photo)
      throw new NotFoundException({ code: 'photo_not_found', message: 'Photo not found.' });
    if (!photo.isMain) {
      await this.prisma.$transaction([
        // The "one main photo" index forbids two at once, so the old one is cleared first.
        this.prisma.userPhoto.updateMany({
          where: { userId, isMain: true },
          data: { isMain: false },
        }),
        this.prisma.userPhoto.update({ where: { id: photoId }, data: { isMain: true } }),
        this.prisma.user.update({
          where: { id: userId },
          data: { isPhotoVerified: false, photoVerifiedAt: null },
        }),
      ]);
    }
    return this.profile.getMe(userId);
  }

  async remove(userId: string, photoId: string): Promise<MeDto> {
    const photo = await this.prisma.userPhoto.findFirst({ where: { id: photoId, userId } });
    if (!photo)
      throw new NotFoundException({ code: 'photo_not_found', message: 'Photo not found.' });

    await this.prisma.$transaction(async (tx) => {
      await tx.userPhoto.delete({ where: { id: photoId } });
      if (photo.isMain) {
        // Deleting the main photo promotes the next one so the profile always has a face.
        const next = await tx.userPhoto.findFirst({
          where: { userId },
          orderBy: { position: 'asc' },
          select: { id: true },
        });
        if (next) await tx.userPhoto.update({ where: { id: next.id }, data: { isMain: true } });
        await tx.user.update({
          where: { id: userId },
          data: { isPhotoVerified: false, photoVerifiedAt: null },
        });
      }
    });
    // File cleanup is best effort: an orphaned object costs pennies, a failed request costs a user.
    this.storage
      .delete(photo.key)
      .catch((error: unknown) =>
        this.logger.warn(`Could not delete ${photo.key}: ${String(error)}`),
      );

    await this.profile.recomputeCompletion(userId);
    return this.profile.getMe(userId);
  }
}
