import {
  DeleteObjectCommand,
  GetObjectCommand,
  HeadObjectCommand,
  PutObjectCommand,
  S3Client,
  S3ServiceException,
} from '@aws-sdk/client-s3';
import { createPresignedPost } from '@aws-sdk/s3-presigned-post';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Env } from '../../config/env.schema.js';
import { LinkSigner } from './link-signer.js';
import { ObjectStorage, type StoredObject, type UploadTicket } from './object-storage.js';

const isMissing = (error: unknown) =>
  error instanceof S3ServiceException &&
  (error.$metadata.httpStatusCode === 404 || ['NotFound', 'NoSuchKey'].includes(error.name));

/** S3 (AWS) or any S3-compatible store such as MinIO. Credentials come from the standard AWS chain. */
@Injectable()
export class S3Storage extends ObjectStorage {
  private readonly client: S3Client;
  private readonly bucket: string;
  private readonly uploadTtl: number;
  private readonly mediaTtl: number;
  private signer: Promise<LinkSigner> | null = null;

  constructor(config: ConfigService<Env, true>) {
    super();
    this.bucket = config.getOrThrow('S3_BUCKET', { infer: true });
    this.uploadTtl = config.get('UPLOAD_URL_TTL_SECONDS', { infer: true });
    this.mediaTtl = config.get('MEDIA_URL_TTL_SECONDS', { infer: true });
    this.client = new S3Client({
      region: config.get('S3_REGION', { infer: true }),
      endpoint: config.get('S3_ENDPOINT', { infer: true }),
      forcePathStyle: config.get('S3_FORCE_PATH_STYLE', { infer: true }) ?? false,
    });
  }

  async createUpload(input: {
    key: string;
    contentType: string;
    maxBytes: number;
  }): Promise<UploadTicket> {
    const { url, fields } = await createPresignedPost(this.client, {
      Bucket: this.bucket,
      Key: input.key,
      Expires: this.uploadTtl,
      // The bucket itself enforces these: the type must match exactly and the size is capped.
      Conditions: [
        ['content-length-range', 1, input.maxBytes],
        ['eq', '$Content-Type', input.contentType],
      ],
      Fields: { 'Content-Type': input.contentType },
    });
    return { url, fields, key: input.key, expiresInSeconds: this.uploadTtl };
  }

  async put(key: string, bytes: Buffer, contentType: string): Promise<void> {
    await this.client.send(
      new PutObjectCommand({
        Bucket: this.bucket,
        Key: key,
        Body: bytes,
        ContentType: contentType,
      }),
    );
  }

  async head(key: string): Promise<StoredObject | null> {
    try {
      const result = await this.client.send(
        new HeadObjectCommand({ Bucket: this.bucket, Key: key }),
      );
      return { size: result.ContentLength ?? 0, contentType: result.ContentType };
    } catch (error) {
      if (isMissing(error)) return null;
      throw error;
    }
  }

  async read(key: string): Promise<Buffer | null> {
    try {
      const { Body } = await this.client.send(
        new GetObjectCommand({ Bucket: this.bucket, Key: key }),
      );
      return Body ? Buffer.from(await Body.transformToByteArray()) : null;
    } catch (error) {
      if (isMissing(error)) return null;
      throw error;
    }
  }

  /**
   * The link for a file stays the same for half its life, so a browser or a phone can cache what it
   * points to. It is good for at least that long after it is handed out.
   */
  async createDownloadUrl(key: string): Promise<string> {
    const step = Math.floor(this.mediaTtl / 2) * 1000;
    this.signer ??= this.makeSigner().catch((error: unknown) => {
      this.signer = null;
      throw error;
    });
    const [signer, identity] = await Promise.all([this.signer, this.client.config.credentials()]);
    return signer.sign(
      identity,
      key,
      this.mediaTtl,
      new Date(Math.floor(Date.now() / step) * step),
    );
  }

  /** The SDK knows where a bucket lives (region, own endpoint, odd names): it makes the first link. */
  private async makeSigner(): Promise<LinkSigner> {
    const { origin, pathname } = new URL(
      await getSignedUrl(this.client, new GetObjectCommand({ Bucket: this.bucket, Key: 'x' })),
    );
    return new LinkSigner({
      origin,
      prefix: pathname.slice(0, -'/x'.length),
      region: await this.client.config.region(),
    });
  }

  async delete(key: string): Promise<void> {
    await this.client.send(new DeleteObjectCommand({ Bucket: this.bucket, Key: key }));
  }
}
