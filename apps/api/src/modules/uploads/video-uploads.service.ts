import { BadRequestException, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Env } from '../../config/env.schema.js';
import {
  ALLOWED_VIDEO_TYPES,
  type AllowedVideoType,
  ObjectStorage,
  type UploadTicket,
  VIDEO_EXTENSION_BY_TYPE,
} from '../../infrastructure/storage/object-storage.js';
import { assertOwnKey, newUploadKey } from './owned-key.js';

/**
 * The same two steps as pictures, with their own types and size limit. The bucket enforces both at
 * upload time, so the API never carries or decodes video.
 */
@Injectable()
export class VideoUploadsService {
  private readonly maxBytes: number;
  private readonly keySecret: string;

  constructor(
    config: ConfigService<Env, true>,
    private readonly storage: ObjectStorage,
  ) {
    this.maxBytes = config.get('MAX_VIDEO_BYTES', { infer: true });
    this.keySecret = config.get('JWT_ACCESS_SECRET', { infer: true });
  }

  async createTicket(
    userId: string,
    folder: string,
    contentType: AllowedVideoType,
    sizeBytes: number,
  ): Promise<UploadTicket> {
    if (sizeBytes > this.maxBytes) {
      throw new BadRequestException({
        code: 'video_too_large',
        message: `Videos can be up to ${Math.floor(this.maxBytes / 1_000_000)} MB.`,
      });
    }
    const extension = VIDEO_EXTENSION_BY_TYPE[contentType];
    const key = newUploadKey(this.keySecret, userId, folder, extension);
    return this.storage.createUpload({ key, contentType, maxBytes: this.maxBytes });
  }

  /** Returns the key when a good video is there; otherwise throws (and removes a bad file). */
  async verify(userId: string, folder: string, key: string): Promise<string> {
    assertOwnKey(this.keySecret, userId, folder, key);
    const object = await this.storage.head(key);
    if (!object) {
      throw new BadRequestException({
        code: 'photo_not_uploaded',
        message: 'Upload the video first.',
      });
    }
    if (
      object.size > this.maxBytes ||
      !ALLOWED_VIDEO_TYPES.includes(object.contentType as AllowedVideoType)
    ) {
      await this.storage.delete(key);
      throw new BadRequestException({
        code: 'invalid_video',
        message: 'Use an MP4 or MOV video within the size limit.',
      });
    }
    return key;
  }
}
