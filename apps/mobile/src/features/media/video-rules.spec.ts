import { describe, expect, it } from 'vitest';
import { videoTypeOf } from './video-rules';

describe('videoTypeOf', () => {
  it('trusts the reported type and falls back to the file name', () => {
    expect(videoTypeOf('video/mp4', 'file:///a.bin')).toBe('video/mp4');
    expect(videoTypeOf(undefined, 'file:///a.MOV')).toBe('video/quicktime');
    expect(videoTypeOf(null, 'file:///a.mp4?x=1')).toBe('video/mp4');
    expect(videoTypeOf('video/webm', 'file:///a.mp4')).toBeNull();
    expect(videoTypeOf(undefined, 'file:///a.avi')).toBeNull();
  });
});
