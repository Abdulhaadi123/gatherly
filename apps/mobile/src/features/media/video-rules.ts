/** The server enforces the size again; the length keeps feeds short and uploads quick. */
export const MAX_VIDEO_BYTES = 50_000_000;
export const MAX_VIDEO_SECONDS = 60;

/** Maps what the picker reports to a type the server accepts, or null. */
export function videoTypeOf(
  mimeType: string | undefined | null,
  uri: string,
): 'video/mp4' | 'video/quicktime' | null {
  const reported = mimeType?.toLowerCase();
  if (reported === 'video/mp4' || reported === 'video/quicktime') return reported;
  if (reported) return null;
  const extension = uri.split('?')[0]?.split('.').pop()?.toLowerCase();
  if (extension === 'mp4') return 'video/mp4';
  return extension === 'mov' ? 'video/quicktime' : null;
}
