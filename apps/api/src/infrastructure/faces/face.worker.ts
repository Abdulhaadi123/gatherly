import { parentPort } from 'node:worker_threads';
import { createFaceEngine } from './face-engine.js';

/** Runs beside the API: reading a picture takes most of a second of nothing but calculating. */
const engine = createFaceEngine();

parentPort?.on('message', async ({ id, picture }: { id: number; picture: Uint8Array }) => {
  try {
    const faces = await (await engine).read(Buffer.from(picture));
    parentPort?.postMessage({ id, faces });
  } catch (error) {
    parentPort?.postMessage({ id, error: String(error) });
  }
});
