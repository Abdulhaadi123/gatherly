/**
 * Phones write where and on what a video was recorded inside the file itself. This blanks those parts
 * before upload, so a recording (on an anonymous post above all) carries no location.
 *
 * MP4 and MOV files are nested boxes: 4 bytes of size, 4 of type, then the content. A private box is
 * renamed to `free` (players skip it) and zeroed. Nothing moves, so the video itself is untouched.
 */
export interface RandomAccess {
  size: number;
  read(offset: number, length: number): Uint8Array;
  write(offset: number, bytes: Uint8Array): void;
}

/** Boxes that hold other boxes on the way to the private ones. */
const CONTAINERS = new Set(['moov', 'trak', 'mdia']);
/** Location, device and tags. No player needs them. */
const PRIVATE = new Set(['udta', 'meta', 'uuid']);
const FREE = Uint8Array.from('free', (c) => c.charCodeAt(0));
const CHUNK = 64 * 1024;

const uint32 = (bytes: Uint8Array, at: number) =>
  ((bytes[at]! << 24) | (bytes[at + 1]! << 16) | (bytes[at + 2]! << 8) | bytes[at + 3]!) >>> 0;

/** False when the file is not an MP4 or MOV we can read, so it cannot be vouched for. */
export function cleanVideoFile(file: RandomAccess): boolean {
  let readable = false;

  function walk(start: number, end: number): boolean {
    let at = start;
    while (at + 8 <= end) {
      const header = file.read(at, Math.min(16, end - at));
      let size = uint32(header, 0);
      let headerSize = 8;
      if (size === 1 && header.length >= 16) {
        size = uint32(header, 8) * 2 ** 32 + uint32(header, 12);
        headerSize = 16;
      } else if (size === 0) size = end - at;
      if (size < headerSize || at + size > end) return false;

      const type = String.fromCharCode(...header.subarray(4, 8));
      if (type === 'moov') readable = true;
      if (PRIVATE.has(type)) {
        file.write(at + 4, FREE);
        for (let done = headerSize; done < size; done += CHUNK)
          file.write(at + done, new Uint8Array(Math.min(CHUNK, size - done)));
      } else if (CONTAINERS.has(type) && !walk(at + headerSize, at + size)) return false;
      at += size;
    }
    return true;
  }

  return walk(0, file.size) && readable;
}
