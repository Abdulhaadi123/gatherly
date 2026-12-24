import { gifUrlSchema } from './gifs.schemas.js';

describe('the address of a GIF', () => {
  it('is on Giphy', () => {
    for (const ok of [
      'https://media2.giphy.com/media/v1.Y2lk/abc123/200w.gif',
      'https://i.giphy.com/abc123.webp',
    ])
      expect(gifUrlSchema.safeParse(ok).success).toBe(true);
  });

  it('is nowhere else', () => {
    for (const bad of [
      'http://media.giphy.com/media/a/200w.gif',
      'https://media.giphy.com.evil.example/a.gif',
      'https://evil.example/media.giphy.com/a.gif',
      'https://media.giphy.com@evil.example/a.gif',
      'https://media.giphy.com/a.gif?who=me',
      'https://media.giphy.com/a.html',
    ])
      expect(gifUrlSchema.safeParse(bad).success).toBe(false);
  });
});
