export interface UploadTicket {
  /** The client POSTs a multipart form here, straight to the storage service (never through the API). */
  url: string;
  /** Form fields that must be sent before the file. They carry the signed upload policy. */
  fields: Record<string, string>;
  key: string;
  expiresInSeconds: number;
}

export interface StoredObject {
  size: number;
  contentType?: string;
}

/**
 * Port for file storage. Photos are uploaded by the phone directly to the bucket with a
 * short-lived signed policy (type and size locked), so the API never carries image bytes.
 */
export abstract class ObjectStorage {
  abstract createUpload(input: {
    key: string;
    contentType: string;
    maxBytes: number;
  }): Promise<UploadTicket>;
  /** Null when the object does not exist. */
  abstract head(key: string): Promise<StoredObject | null>;
  /** Short-lived signed link to read a private object. */
  abstract createDownloadUrl(key: string): Promise<string>;
  abstract delete(key: string): Promise<void>;
}

export const ALLOWED_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const;
export type AllowedImageType = (typeof ALLOWED_IMAGE_TYPES)[number];

export const EXTENSION_BY_TYPE: Record<AllowedImageType, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
};
