import { createHmac, randomUUID, timingSafeEqual } from 'node:crypto';
import { BadRequestException } from '@nestjs/common';

/**
 * Folders whose files can appear on an anonymous post or comment. Readers see the key inside the
 * download link, so it must not say who uploaded: in place of the person's id it carries a signature
 * only the server can check, different for every file.
 */
const UNNAMED_FOLDERS: ReadonlySet<string> = new Set([
  'post-images',
  'comment-images',
  'post-videos',
]);

/**
 * Pictures nobody should keep. They get a folder of their own at the top, so the bucket can clear out
 * whatever was left behind (see "File storage" in the runbook).
 */
const SHORT_LIVED_FOLDERS: ReadonlySet<string> = new Set(['face-checks']);

const ownFolder = (userId: string, folder: string) =>
  SHORT_LIVED_FOLDERS.has(folder) ? `${folder}/${userId}/` : `users/${userId}/${folder}/`;

const sign = (secret: string, userId: string, file: string) =>
  createHmac('sha256', secret).update(`upload-key:${userId}:${file}`).digest('hex').slice(0, 32);

export function newUploadKey(
  secret: string,
  userId: string,
  folder: string,
  extension: string,
): string {
  const id = randomUUID();
  if (!UNNAMED_FOLDERS.has(folder)) return `${ownFolder(userId, folder)}${id}.${extension}`;
  const signature = sign(secret, userId, `${folder}/${id}.${extension}`);
  return `${folder}/${id}-${signature}.${extension}`;
}

const UNNAMED_KEY = /^([a-z-]+)\/([0-9a-f-]{36})-([0-9a-f]{32})\.([a-z0-9]+)$/;

function isOwnKey(secret: string, userId: string, folder: string, key: string): boolean {
  if (!UNNAMED_FOLDERS.has(folder))
    return key.startsWith(ownFolder(userId, folder)) && !key.includes('..');
  const [, keyFolder, id, signature, extension] = UNNAMED_KEY.exec(key) ?? [];
  if (keyFolder !== folder || !signature) return false;
  const expected = sign(secret, userId, `${folder}/${id}.${extension}`);
  return timingSafeEqual(Buffer.from(signature), Buffer.from(expected));
}

/** A key is only ever accepted from the person it was issued to. */
export function assertOwnKey(secret: string, userId: string, folder: string, key: string): void {
  if (!isOwnKey(secret, userId, folder, key)) {
    throw new BadRequestException({
      code: 'invalid_photo_key',
      message: 'This file does not belong to you.',
    });
  }
}
