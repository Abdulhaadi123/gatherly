export interface UploadTicket {
  url: string;
  fields: Record<string, string>;
}

export interface PickedFile {
  uri: string;
  name: string;
  mimeType: string;
}

/**
 * Builds the multipart form for a direct-to-storage upload. The signed policy fields MUST come first
 * and the file LAST (storage ignores anything after the file), so the order is fixed here and tested.
 */
export function buildUploadForm(ticket: UploadTicket, file: PickedFile): FormData {
  const form = new FormData();
  for (const [name, value] of Object.entries(ticket.fields)) form.append(name, value);
  // React Native's FormData accepts { uri, name, type } as a file.
  form.append('file', { uri: file.uri, name: file.name, type: file.mimeType } as unknown as Blob);
  return form;
}

const ALLOWED = ['image/jpeg', 'image/png', 'image/webp'] as const;
export type AllowedImageType = (typeof ALLOWED)[number];

/** The picker can report odd types (image/jpg, missing). Maps to one the server accepts, or null. */
export function normalizeImageType(
  mimeType: string | undefined | null,
  uri: string,
): AllowedImageType | null {
  const guess = (mimeType ?? '').toLowerCase().replace('image/jpg', 'image/jpeg');
  if ((ALLOWED as readonly string[]).includes(guess)) return guess as AllowedImageType;
  const extension = uri.split('?')[0]?.split('.').pop()?.toLowerCase();
  if (extension === 'jpg' || extension === 'jpeg') return 'image/jpeg';
  if (extension === 'png') return 'image/png';
  if (extension === 'webp') return 'image/webp';
  return null;
}
