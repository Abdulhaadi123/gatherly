import { randomUUID } from 'node:crypto';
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

/**
 * The two-step picture upload every feature shares (circle covers, post images, plan covers): the
 * phone asks for a signed slot, sends the picture straight to storage, then names the file when it
 * creates the thing. This service issues the slot and, later, proves the file is really there, is the
 * right kind and size, and lives in the caller's own folder. The API never carries image bytes.
 */
@Injectable()
export class ImageUploadsService {
  private readonly maxBytes: number;

  constructor(
    config: ConfigService<Env, true>,
    private readonly storage: ObjectStorage,
  ) {
    this.maxBytes = config.get('MAX_UPLOAD_BYTES', { infer: true });
  }

  private prefix(userId: string, folder: string) {
    return `users/${userId}/${folder}/`;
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
    const key = `${this.prefix(userId, folder)}${randomUUID()}.${EXTENSION_BY_TYPE[contentType]}`;
    return this.storage.createUpload({ key, contentType, maxBytes: this.maxBytes });
  }

  /** Returns the key when it is a good picture in the person's own folder; otherwise throws (and removes a bad file). */
  async verify(userId: string, folder: string, key: string): Promise<string> {
    if (!key.startsWith(this.prefix(userId, folder)) || key.includes('..')) {
      throw new BadRequestException({
        code: 'invalid_photo_key',
        message: 'This picture does not belong to you.',
      });
    }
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
