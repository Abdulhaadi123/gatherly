import { describe, expect, it, vi } from 'vitest';
import { buildUploadForm, normalizeImageType, sendToStorage } from './upload';

describe('buildUploadForm', () => {
  const read = async () =>
    new Blob([new Uint8Array([1, 2, 3])], { type: 'application/octet-stream' });

  it('sends the signed fields first and the file last', async () => {
    const form = await buildUploadForm(
      {
        url: 'https://bucket.example',
        fields: {
          key: 'users/1/photos/a.jpg',
          'Content-Type': 'image/jpeg',
          Policy: 'abc',
          'X-Amz-Signature': 'sig',
        },
      },
      { uri: 'file:///photo.jpg', name: 'photo.jpg', mimeType: 'image/jpeg' },
      read,
    );
    const names = [...form.keys()];
    expect(names).toEqual(['key', 'Content-Type', 'Policy', 'X-Amz-Signature', 'file']);
    expect(names.at(-1)).toBe('file');
  });

  it('sends the picture as a real file with its name, type and bytes (not the old { uri } object)', async () => {
    const form = await buildUploadForm(
      { url: 'https://bucket.example', fields: { key: 'k' } },
      { uri: 'content://media/42', name: 'me.png', mimeType: 'image/png' },
      read,
    );
    const file = form.get('file') as File;
    expect(file).toBeInstanceOf(Blob);
    expect(file.name).toBe('me.png');
    expect(file.type).toBe('image/png');
    expect(file.size).toBe(3);
  });
});

describe('normalizeImageType', () => {
  it('keeps allowed types and repairs image/jpg', () => {
    expect(normalizeImageType('image/png', 'x')).toBe('image/png');
    expect(normalizeImageType('IMAGE/JPG', 'x')).toBe('image/jpeg');
  });

  it('falls back to the file extension when the picker reports nothing', () => {
    expect(normalizeImageType(undefined, 'file:///a/b/photo.JPEG?cache=1')).toBe('image/jpeg');
    expect(normalizeImageType(null, 'file:///a.webp')).toBe('image/webp');
  });

  it('rejects types the server would refuse', () => {
    expect(normalizeImageType('image/heic', 'file:///a.heic')).toBeNull();
    expect(normalizeImageType('application/pdf', 'file:///a.pdf')).toBeNull();
  });
});

describe('sendToStorage', () => {
  it('reports a dropped connection as a network error', async () => {
    vi.stubGlobal(
      'XMLHttpRequest',
      class {
        response = new Blob(['x']);
        onload = () => {};
        onerror = () => {};
        responseType = '';
        open() {}
        send() {
          this.onload();
        }
      },
    );
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Network request failed')));
    await expect(
      sendToStorage(
        { url: 'https://storage.test/upload', fields: {} },
        { uri: 'file:///voice.m4a', name: 'voice.m4a', mimeType: 'audio/mp4' },
        'audio/mp4',
      ),
    ).rejects.toMatchObject({ status: 0, code: 'network_error' });
    vi.unstubAllGlobals();
  });
});
