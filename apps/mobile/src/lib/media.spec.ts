import { describe, expect, it } from 'vitest';
import { mediaSource } from './media';

describe('mediaSource', () => {
  it('keeps one cache entry for a picture however its link is signed', () => {
    const first = mediaSource('https://files.test/users/u1/a.jpg?X-Amz-Signature=1');
    const later = mediaSource('https://files.test/users/u1/a.jpg?X-Amz-Signature=2');
    expect(first?.cacheKey).toBe('https://files.test/users/u1/a.jpg');
    expect(later?.cacheKey).toBe(first?.cacheKey);
    expect(later?.uri).toContain('Signature=2');
  });

  it('leaves a file on the phone alone, and nothing as nothing', () => {
    expect(mediaSource('file:///tmp/a.jpg')).toEqual({ uri: 'file:///tmp/a.jpg' });
    expect(mediaSource(null)).toBeUndefined();
  });
});
