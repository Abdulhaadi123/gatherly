import 'server-only';
import { attempt } from './api';

const TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const;

/** Sends a chosen picture to storage. No picture is fine: the key is then left out. */
export async function uploadPicture(
  file: FormDataEntryValue | null,
  kind: 'promo' | 'sponsor',
): Promise<{ ok: true; key?: string } | { ok: false; message: string }> {
  if (!(file instanceof File) || file.size === 0) return { ok: true };
  const contentType = TYPES.find((type) => type === file.type);
  if (!contentType) return { ok: false, message: 'Use a JPEG, PNG or WebP picture.' };
  const ticket = await attempt((api) =>
    api.POST('/v1/admin/growth/picture-upload-url', {
      body: { kind, contentType, sizeBytes: file.size },
    }),
  );
  if (!ticket.ok) return ticket;

  // Storage wants the signed fields first and ignores anything after the file.
  const form = new FormData();
  for (const [name, value] of Object.entries(ticket.data.fields)) form.append(name, value);
  form.append('file', file, 'picture');
  const sent = await fetch(ticket.data.url, { method: 'POST', body: form }).catch(() => null);
  return sent?.ok
    ? { ok: true, key: ticket.data.key }
    : { ok: false, message: 'The picture could not be stored. Try again.' };
}
