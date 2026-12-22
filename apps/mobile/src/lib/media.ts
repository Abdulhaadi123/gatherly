/**
 * The source for a picture from the server. Its link is signed and changes now and then, but the file
 * behind a path never does (every upload gets its own random name), so the path is the cache key and
 * the phone downloads each picture once. A file still on the phone is used as it is.
 */
export function mediaSource(uri: string | null | undefined) {
  if (!uri) return undefined;
  return uri.startsWith('http') ? { uri, cacheKey: uri.split('?')[0] } : { uri };
}
