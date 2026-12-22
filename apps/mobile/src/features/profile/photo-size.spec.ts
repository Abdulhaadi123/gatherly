import { describe, expect, it } from 'vitest';
import { shrinkTo } from './photo-size';

describe('shrinkTo', () => {
  it('leaves a picture that already fits', () => {
    expect(shrinkTo(1920, 1080)).toBeNull();
    expect(shrinkTo(800, 800)).toBeNull();
  });

  it('limits the longer side, whichever it is', () => {
    expect(shrinkTo(4000, 3000)).toEqual({ width: 1920 });
    expect(shrinkTo(1080, 2400)).toEqual({ height: 1920 });
  });
});
