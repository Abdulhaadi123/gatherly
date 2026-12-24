import { GetObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { describe, expect, it } from 'vitest';
import { LinkSigner } from './link-signer.js';

const identity = { accessKeyId: 'AKIDEXAMPLE', secretAccessKey: 'made/up+secret' };
const at = new Date('2026-05-01T10:00:00Z');
const region = 'ap-south-1';
const sdkLink = (key: string, credentials: object, client: object = {}) =>
  getSignedUrl(
    new S3Client({ region, credentials: { ...identity, ...credentials }, ...client }),
    new GetObjectCommand({ Bucket: 'media', Key: key }),
    { expiresIn: 3600, signingDate: at },
  );

describe('LinkSigner', () => {
  const aws = { origin: 'https://media.s3.ap-south-1.amazonaws.com', prefix: '', region };

  it.each(['users/u1/photos/a.jpg', "odd names/ph'o(t)o!*+ü=&.jpg"])(
    'makes the same link as the AWS SDK for %s',
    async (key) => {
      expect(new LinkSigner(aws).sign(identity, key, 3600, at)).toBe(await sdkLink(key, {}));
    },
  );

  it('signs with the temporary identity of a server role', async () => {
    const role = { ...identity, sessionToken: 'a/token+with=signs' };
    expect(new LinkSigner(aws).sign(role, 'a.jpg', 3600, at)).toBe(await sdkLink('a.jpg', role));
  });

  it('knows a store of our own, where the bucket is part of the path', async () => {
    const own = { origin: 'http://localhost:9000', prefix: '/media', region };
    expect(new LinkSigner(own).sign(identity, 'a.jpg', 3600, at)).toBe(
      await sdkLink('a.jpg', {}, { endpoint: own.origin, forcePathStyle: true }),
    );
  });

  it('takes a new key of the day, and a new secret, when they change', async () => {
    const signer = new LinkSigner(aws);
    const first = signer.sign(identity, 'a.jpg', 3600, at);
    const other = { ...identity, secretAccessKey: 'another' };
    expect(signer.sign(other, 'a.jpg', 3600, at)).toBe(await sdkLink('a.jpg', other));
    signer.sign(identity, 'a.jpg', 3600, new Date('2026-05-02T10:00:00Z'));
    expect(signer.sign(identity, 'a.jpg', 3600, at)).toBe(first);
  });
});
