import { BadRequestException, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Env } from '../../config/env.schema.js';
import {
  ALLOWED_IMAGE_TYPES,
  type AllowedImageType,
  EXTENSION_BY_TYPE,
  ObjectStorage,
  type UploadTicket,
} from '../../infrastructure/storage/object-storage.js';
import { assertOwnKey, newUploadKey } from './owned-key.js';

/**
 * The two-step picture upload every feature shares (circle covers, post images, plan covers): the
 * phone asks for a signed slot, sends the picture straight to storage, then names the file when it
 * creates the thing. This service issues the slot and, later, proves the file is really there, is the
 * right kind and size, and was uploaded by the caller. The API never carries image bytes.
 */
@Injectable()
export class ImageUploadsService {
  private readonly maxBytes: number;
  private readonly keySecret: string;

  constructor(
    config: ConfigService<Env, true>,
    private readonly storage: ObjectStorage,
  ) {
    this.maxBytes = config.get('MAX_UPLOAD_BYTES', { infer: true });
    this.keySecret = config.get('JWT_ACCESS_SECRET', { infer: true });
  }

  async createTicket(
    userId: string,
    folder: string,
    contentType: AllowedImageType,
    sizeBytes: number,
  ): Promise<UploadTicket> {
    if (sizeBytes > this.maxBytes) {
      throw new BadRequestException({
        code: 'photo_too_large',
        message: `Pictures can be up to ${Math.floor(this.maxBytes / 1_000_000)} MB.`,
      });
    }
    const key = newUploadKey(this.keySecret, userId, folder, EXTENSION_BY_TYPE[contentType]);
    return this.storage.createUpload({ key, contentType, maxBytes: this.maxBytes });
  }

  /** Returns the key when it is a good picture the person uploaded; otherwise throws (and removes a bad file). */
  async verify(userId: string, folder: string, key: string): Promise<string> {
    assertOwnKey(this.keySecret, userId, folder, key);
    const object = await this.storage.head(key);
    if (!object)
      throw new BadRequestException({
        code: 'photo_not_uploaded',
        message: 'Upload the picture first.',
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
    return key;
  }

  /** Signed link for showing a stored picture. */
  url(key: string): Promise<string> {
    return this.storage.createDownloadUrl(key);
  }
}
