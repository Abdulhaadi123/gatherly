import { Injectable } from '@nestjs/common';
import { ObjectStorage, type StoredObject, type UploadTicket } from './object-storage.js';

/** Test and offline driver. `simulateUpload` plays the part of the phone uploading to the bucket. */
@Injectable()
export class MemoryStorage extends ObjectStorage {
  private readonly objects = new Map<string, StoredObject & { bytes?: Buffer }>();

  async createUpload(input: {
    key: string;
    contentType: string;
    maxBytes: number;
  }): Promise<UploadTicket> {
    return {
      url: 'https://storage.test/upload',
      fields: {
        key: input.key,
        'Content-Type': input.contentType,
        policy: `max=${input.maxBytes}`,
      },
      key: input.key,
      expiresInSeconds: 300,
    };
  }

  async put(key: string, bytes: Buffer, contentType: string): Promise<void> {
    this.simulateUpload(key, bytes.length, contentType, bytes);
  }

  async head(key: string): Promise<StoredObject | null> {
    const object = this.objects.get(key);
    return object ? { size: object.size, contentType: object.contentType } : null;
  }

  async read(key: string): Promise<Buffer | null> {
    return this.objects.get(key)?.bytes ?? null;
  }

  async createDownloadUrl(key: string): Promise<string> {
    return `https://media.test/${key}?signature=test`;
  }

  async delete(key: string): Promise<void> {
    this.objects.delete(key);
  }

  simulateUpload(key: string, size = 200_000, contentType = 'image/jpeg', bytes?: Buffer): void {
    this.objects.set(key, { size, contentType, bytes });
  }

  has(key: string): boolean {
    return this.objects.has(key);
  }
}
