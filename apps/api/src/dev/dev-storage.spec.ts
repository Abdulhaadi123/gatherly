import { describe, expect, it } from 'vitest';
import { byteRange, DevStorage, parseMultipart } from './dev-storage.js';

const BOUNDARY = '----test-boundary';
const form = (parts: { name: string; value: Buffer | string; type?: string; file?: boolean }[]) =>
  Buffer.concat([
    ...parts.map((p) =>
      Buffer.concat([
        Buffer.from(
          `--${BOUNDARY}\r\nContent-Disposition: form-data; name="${p.name}"${
            p.file ? '; filename="photo.jpg"' : ''
          }\r\n${p.type ? `Content-Type: ${p.type}\r\n` : ''}\r\n`,
        ),
        Buffer.isBuffer(p.value) ? p.value : Buffer.from(p.value),
        Buffer.from('\r\n'),
      ]),
    ),
    Buffer.from(`--${BOUNDARY}--\r\n`),
  ]);

describe('parseMultipart', () => {
  it('reads fields and the file, keeping the file bytes exactly (even ones that look like text markers)', () => {
    const bytes = Buffer.from([0xff, 0xd8, 0xff, 0x00, 0x0d, 0x0a, 0x2d, 0x2d, 0x01, 0xff]);
    const parts = parseMultipart(
      form([
        { name: 'key', value: 'users/u1/photos/a.jpg' },
        { name: 'Content-Type', value: 'image/jpeg' },
        { name: 'file', value: bytes, type: 'image/jpeg', file: true },
      ]),
      BOUNDARY,
    );
    expect(parts.map((p) => p.name)).toEqual(['key', 'Content-Type', 'file']);
    expect(parts[0]!.data.toString()).toBe('users/u1/photos/a.jpg');
    expect(parts[2]!.data.equals(bytes)).toBe(true);
    expect(parts[2]!.contentType).toBe('image/jpeg');
  });

  it('returns nothing for a body without parts', () => {
    expect(parseMultipart(Buffer.from('nothing here'), BOUNDARY)).toEqual([]);
  });
});

describe('byteRange', () => {
  it('reads the part a player asks for and ignores anything odd', () => {
    expect(byteRange('bytes=0-', 100)).toEqual({ start: 0, end: 99 });
    expect(byteRange('bytes=10-20', 100)).toEqual({ start: 10, end: 20 });
    expect(byteRange('bytes=90-500', 100)).toEqual({ start: 90, end: 99 });
    expect(byteRange('bytes=100-', 100)).toBeNull();
    expect(byteRange('bytes=-5', 100)).toBeNull();
    expect(byteRange(undefined, 100)).toBeNull();
  });
});

describe('DevStorage', () => {
  it('hands out reachable addresses and serves back what was uploaded', async () => {
    const storage = new DevStorage('http://192.0.2.1:3000');
    const ticket = await storage.createUpload({
      key: 'users/u1/photos/a.jpg',
      contentType: 'image/jpeg',
      maxBytes: 1000,
    });
    expect(ticket.url).toBe('http://192.0.2.1:3000/dev-storage/upload');
    expect(await storage.head('users/u1/photos/a.jpg')).toBeNull();

    storage.save('users/u1/photos/a.jpg', {
      bytes: Buffer.from('abc'),
      contentType: 'image/jpeg',
    });
    expect(await storage.head('users/u1/photos/a.jpg')).toEqual({
      size: 3,
      contentType: 'image/jpeg',
    });
    expect(String(await storage.read('users/u1/photos/a.jpg'))).toBe('abc');
    expect(await storage.createDownloadUrl('users/u1/photos/a.jpg')).toBe(
      'http://192.0.2.1:3000/dev-storage/files/users/u1/photos/a.jpg',
    );

    await storage.delete('users/u1/photos/a.jpg');
    expect(storage.file('users/u1/photos/a.jpg')).toBeNull();
    expect(await storage.read('users/u1/photos/a.jpg')).toBeNull();
    expect(await storage.head('users/u1/photos/a.jpg')).toBeNull();
  });
});
