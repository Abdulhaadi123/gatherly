import { describe, expect, it } from 'vitest';
import { cleanVideoFile, type RandomAccess } from './mp4-clean';

const text = (value: string) => Uint8Array.from(value, (c) => c.charCodeAt(0));
const join = (...parts: Uint8Array[]) => Uint8Array.from(parts.flatMap((part) => [...part]));
function box(type: string, ...content: Uint8Array[]): Uint8Array {
  const body = join(...content);
  const size = new Uint8Array(4);
  new DataView(size.buffer).setUint32(0, body.length + 8);
  return join(size, text(type), body);
}
const memory = (bytes: Uint8Array): RandomAccess => ({
  size: bytes.length,
  read: (offset, length) => bytes.slice(offset, offset + length),
  write: (offset, data) => bytes.set(data, offset),
});
const asText = (bytes: Uint8Array) => String.fromCharCode(...bytes);

describe('cleanVideoFile', () => {
  it('blanks location and tags and leaves the picture and sound exactly where they were', () => {
    const video = join(
      box('ftyp', text('isom')),
      box('mdat', text('FRAMES udta not a box')),
      box(
        'moov',
        box('mvhd', text('timing')),
        box('udta', box('loc ', text('+30.1575+071.5249/'))),
        box('meta', text('com.apple.quicktime.location.ISO6709')),
        box('trak', box('tkhd', text('rotation')), box('udta', text('Pixel 7'))),
      ),
    );
    const before = video.length;

    expect(cleanVideoFile(memory(video))).toBe(true);

    const after = asText(video);
    expect(video.length).toBe(before);
    for (const secret of ['30.1575', 'ISO6709', 'Pixel 7']) expect(after).not.toContain(secret);
    for (const kept of ['FRAMES udta not a box', 'timing', 'rotation'])
      expect(after).toContain(kept);
  });

  it('refuses a file it cannot read', () => {
    expect(cleanVideoFile(memory(text('this is not a video at all')))).toBe(false);
    expect(cleanVideoFile(memory(box('ftyp', text('isom'))))).toBe(false);
    const cutShort = box('moov', box('udta', text('x'))).slice(0, 12);
    expect(cleanVideoFile(memory(cutShort))).toBe(false);
  });
});
