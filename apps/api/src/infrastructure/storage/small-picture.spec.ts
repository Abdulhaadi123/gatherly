import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import { smallKeyOf, smallPicture } from './small-picture.js';

const photo = (width: number, height: number) =>
  sharp({
    create: {
      width,
      height,
      channels: 3,
      background: '#888',
      noise: { type: 'gaussian', mean: 128, sigma: 30 },
    },
  })
    .jpeg({ quality: 80 })
    .toBuffer();

describe('the small copy of a photo', () => {
  it('is a small square, whatever came in', async () => {
    const big = await photo(1920, 1280);
    const small = await smallPicture(big);
    expect(await sharp(small!).metadata()).toMatchObject({
      width: 384,
      height: 384,
      format: 'webp',
    });
    // Noise is the hardest picture there is to make small.
    expect(small!.length).toBeLessThan(big.length / 8);
  });

  it('does not blow up a photo that is small already', async () => {
    const { width, height } = await sharp((await smallPicture(await photo(200, 300)))!).metadata();
    expect(Math.max(width, height)).toBeLessThanOrEqual(300);
  });

  it('says so when the file is no picture', async () => {
    expect(await smallPicture(Buffer.from('<script>alert(1)</script>'))).toBeNull();
  });

  it('lives beside the photo', () => {
    expect(smallKeyOf('users/1/photos/a-b.jpg')).toBe('users/1/photos/a-b-small.webp');
  });
});
