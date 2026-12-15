import { describe, expect, it } from 'vitest';
import { buildUploadForm, normalizeImageType } from './upload';

describe('buildUploadForm', () => {
  it('sends the signed fields first and the file last', () => {
    const form = buildUploadForm(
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
    );
    const names = [...form.keys()];
    expect(names).toEqual(['key', 'Content-Type', 'Policy', 'X-Amz-Signature', 'file']);
    expect(names.at(-1)).toBe('file');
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
