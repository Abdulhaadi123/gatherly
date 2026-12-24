import { readFile } from 'node:fs/promises';
import type { ObjectStorage } from './object-storage.js';

/**
 * Puts a picture that belongs to the app where the photos are, unless it is there. A new picture gets
 * a new key, since phones keep the old one.
 */
export async function hangPicture(storage: ObjectStorage, key: string, file: URL): Promise<void> {
  if (await storage.head(key)) return;
  await storage.put(key, await readFile(file), 'image/jpeg');
}
