import sharp from 'sharp';
import { expect, it } from 'vitest';
import { createFaceEngine } from './face-engine.js';

// No picture of a person belongs in the repository, so this shows that the library, its models and
// the picture reader work together, not that faces are found.
it('loads the models that are installed and finds nobody in an empty picture', async () => {
  const engine = await createFaceEngine();
  const wall = await sharp({
    create: { width: 1200, height: 900, channels: 4, background: '#c8b7a6' },
  })
    .png()
    .toBuffer();
  await expect(engine.read(wall)).resolves.toEqual([]);
  await expect(engine.read(Buffer.from('not a picture'))).rejects.toThrow();
}, 60_000);
