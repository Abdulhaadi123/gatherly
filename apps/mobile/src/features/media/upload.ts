import { ApiError } from '@gatherly/api-client';

export interface UploadTicket {
  url: string;
  fields: Record<string, string>;
}

export interface PickedFile {
  uri: string;
  name: string;
  mimeType: string;
}

/** A picture that was picked, drawn again and measured. */
export type Picture = PickedFile & { sizeBytes: number };

type ReadFile = (uri: string) => Promise<Blob>;

/**
 * Reads a picked file (file:// or content://) into a Blob. XMLHttpRequest is used because it can read
 * local files on every phone; the app's `fetch` cannot.
 */
export const readLocalFile: ReadFile = (uri) =>
  new Promise((resolve, reject) => {
    const request = new XMLHttpRequest();
    request.onload = () => resolve(request.response as Blob);
    request.onerror = () => reject(new Error('The picked photo could not be read.'));
    request.responseType = 'blob';
    request.open('GET', uri, true);
    request.send(null);
  });

/**
 * Builds the multipart form for a direct-to-storage upload. The signed policy fields MUST come first
 * and the file LAST (storage ignores anything after the file), so the order is fixed here and tested.
 * The file is sent as a real Blob: Expo's network layer no longer accepts the old `{ uri, name, type }` form.
 */
export async function buildUploadForm(
  ticket: UploadTicket,
  file: PickedFile,
  read: ReadFile = readLocalFile,
): Promise<FormData> {
  const form = new FormData();
  for (const [name, value] of Object.entries(ticket.fields)) form.append(name, value);
  const blob = await read(file.uri);
  // The three-argument form (value, filename) exists on every FormData we run on but not in every type definition.
  (form as unknown as { append(n: string, v: Blob, filename: string): void }).append(
    'file',
    new Blob([blob], { type: file.mimeType }),
    file.name,
  );
  return form;
}

/** Sends a picked picture to the signed storage slot. Throws `upload_failed` when storage refuses it. */
export async function sendToStorage(
  ticket: UploadTicket,
  file: PickedFile,
  contentType: string,
): Promise<void> {
  const body = await buildUploadForm(ticket, { ...file, mimeType: contentType });
  // A dropped connection is thrown as a bare TypeError; name it, so the person is told to check it.
  const response = await fetch(ticket.url, { method: 'POST', body }).catch(() => {
    throw new ApiError(0, 'network_error', 'The upload did not reach storage.');
  });
  if (!response.ok)
    throw new ApiError(
      response.status,
      'upload_failed',
      'The picture could not be uploaded. Try again.',
    );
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

/** Checks a picture, asks for a signed place for it and sends it there. Returns its key. */
export async function uploadPicture(
  file: Picture,
  askTicket: (body: {
    contentType: AllowedImageType;
    sizeBytes: number;
  }) => Promise<UploadTicket & { key: string }>,
): Promise<string> {
  const contentType = normalizeImageType(file.mimeType, file.uri);
  if (!contentType)
    throw new ApiError(400, 'unsupported_image', 'Use a JPEG, PNG or WebP picture.');
  const ticket = await askTicket({ contentType, sizeBytes: file.sizeBytes });
  await sendToStorage(ticket, file, contentType);
  return ticket.key;
}
