import { describe, expect, it } from 'vitest';
import { assertOwnKey, newUploadKey } from './owned-key.js';

const SECRET = 'test-secret-that-is-long-enough-to-sign-with';
const ME = '01900000-0000-7000-8000-000000000001';
const OTHER = '01900000-0000-7000-8000-000000000002';
const accepts = (userId: string, folder: string, key: string) => {
  try {
    assertOwnKey(SECRET, userId, folder, key);
    return true;
  } catch {
    return false;
  }
};

describe('upload keys', () => {
  it('keeps ordinary files in the person’s own folder', () => {
    const key = newUploadKey(SECRET, ME, 'plan-covers', 'jpg');
    expect(key.startsWith(`users/${ME}/plan-covers/`)).toBe(true);
    expect(accepts(ME, 'plan-covers', key)).toBe(true);
    expect(accepts(OTHER, 'plan-covers', key)).toBe(false);
    expect(accepts(ME, 'plan-covers', `users/${ME}/plan-covers/../photos/a.jpg`)).toBe(false);
  });

  it('never puts the person’s id where readers of an anonymous post would see it', () => {
    const first = newUploadKey(SECRET, ME, 'post-images', 'jpg');
    const second = newUploadKey(SECRET, ME, 'post-images', 'jpg');
    expect(first).not.toContain(ME);
    // Nothing in two keys of one person links them.
    expect(first.slice(-36)).not.toBe(second.slice(-36));
    expect(accepts(ME, 'post-images', first)).toBe(true);
    expect(accepts(OTHER, 'post-images', first)).toBe(false);
    expect(accepts(ME, 'post-videos', first)).toBe(false);
    expect(accepts(ME, 'post-images', first.replace(/\.jpg$/, '.png'))).toBe(false);
  });
});
