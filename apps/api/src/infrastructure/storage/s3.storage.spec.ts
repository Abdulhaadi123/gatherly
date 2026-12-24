import { S3Client } from '@aws-sdk/client-s3';
import type { ConfigService } from '@nestjs/config';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { Env } from '../../config/env.schema.js';
import { S3Storage } from './s3.storage.js';

const settings: Record<string, unknown> = {
  S3_BUCKET: 'media',
  S3_REGION: 'ap-south-1',
  UPLOAD_URL_TTL_SECONDS: 300,
  MEDIA_URL_TTL_SECONDS: 3600,
};
const config = {
  get: (key: string) => settings[key],
  getOrThrow: (key: string) => settings[key],
} as unknown as ConfigService<Env, true>;

beforeAll(() => {
  // Signing happens on this machine; these only have to exist.
  vi.stubEnv('AWS_ACCESS_KEY_ID', 'test');
  vi.stubEnv('AWS_SECRET_ACCESS_KEY', 'test');
  vi.useFakeTimers({ toFake: ['Date'] });
});
afterAll(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
});

describe('S3Storage.createDownloadUrl', () => {
  it('hands out one link for half an hour, then a new one', async () => {
    const storage = new S3Storage(config);
    const at = async (time: string) => {
      vi.setSystemTime(new Date(`2026-05-01T${time}Z`));
      return storage.createDownloadUrl('users/u1/photos/a.jpg');
    };

    const first = await at('10:00:05');
    expect(await at('10:29:59')).toBe(first);
    expect(await at('10:30:01')).not.toBe(first);
    expect(first).toContain('X-Amz-Date=20260501T100000Z');
    expect(first).toContain('X-Amz-Expires=3600');
    expect(first).toMatch(
      /^https:\/\/media\.s3\.ap-south-1\.amazonaws\.com\/users\/u1\/photos\/a\.jpg\?/,
    );
  });
});

describe('S3Storage.put', () => {
  it('stores a file of our own with its type', async () => {
    const send = vi.spyOn(S3Client.prototype, 'send').mockResolvedValue({} as never);
    const bytes = Buffer.from('a picture');
    await new S3Storage(config).put('app/cover.jpg', bytes, 'image/jpeg');
    expect(send.mock.calls[0]![0].input).toEqual({
      Bucket: 'media',
      Key: 'app/cover.jpg',
      Body: bytes,
      ContentType: 'image/jpeg',
    });
    send.mockRestore();
  });
});
