import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import path from 'node:path';
import type * as Tensors from '@tensorflow/tfjs-core';
import type * as FaceApi from '@vladmandic/face-api';
import sharp from 'sharp';
import type { Face } from './face-reader.js';

const require = createRequire(import.meta.url);
/** Faces are found on a small copy; more detail costs time and changes nothing. */
const LONGEST_SIDE = 800;
/** A small file can hide an enormous picture. */
const MAX_PIXELS = 50_000_000;
const MIN_CONFIDENCE = 0.5;
const MAX_FACES = 5;

/** Landmarks, of the usual 68, that tell where the head points. */
const NOSE_TIP = 30;
const OUTER_EYES = [36, 45] as const;

type Library = typeof FaceApi;
type Net = 'ssdMobilenetv1' | 'faceLandmark68Net' | 'faceRecognitionNet';
const MODELS: Record<Net, string> = {
  ssdMobilenetv1: 'ssd_mobilenetv1_model',
  faceLandmark68Net: 'face_landmark_68_model',
  faceRecognitionNet: 'face_recognition_model',
};

/**
 * The library writes `tensor.add(x)` where the core of TensorFlow.js, the only part installed, has
 * `add(tensor, x)`. The full package adds those methods the same way.
 */
function addMethods(tf: typeof Tensors): void {
  const methods = tf.Tensor.prototype as unknown as Record<string, unknown>;
  for (const [name, operation] of Object.entries(tf) as Array<[string, unknown]>)
    if (typeof operation === 'function' && /^[a-z]/.test(name) && !(name in methods))
      methods[name] = function (this: unknown, ...rest: unknown[]) {
        return operation(this, ...rest);
      };
  methods.toFloat = function (this: Tensors.Tensor) {
    return tf.cast(this, 'float32');
  };
  methods.toInt = function (this: Tensors.Tensor) {
    return tf.cast(this, 'int32');
  };
  methods.as1D = function (this: Tensors.Tensor) {
    return tf.reshape(this, [this.size]);
  };
  for (const rank of [2, 3, 4])
    methods[`as${rank}D`] = function (this: Tensors.Tensor, ...shape: number[]) {
      return tf.reshape(this, shape);
    };
}

/** Loads the models that ship with the library; nothing is fetched and nothing leaves this machine. */
export async function createFaceEngine(): Promise<{ read(picture: Buffer): Promise<Face[]> }> {
  const home = path.dirname(require.resolve('@vladmandic/face-api'));
  const library = require('@vladmandic/face-api/dist/face-api.node-wasm.js') as Library;
  const tf = library.tf as unknown as typeof Tensors;
  addMethods(tf);
  const wasm = require('@tensorflow/tfjs-backend-wasm') as { setWasmPaths(folder: string): void };
  wasm.setWasmPaths(path.dirname(require.resolve('@tensorflow/tfjs-backend-wasm')) + path.sep);
  await tf.setBackend('wasm');
  await tf.ready();
  const models = path.join(home, '..', 'model');
  await Promise.all(
    Object.entries(MODELS).map(async ([net, file]) => {
      const [weights, manifest] = await Promise.all([
        readFile(path.join(models, `${file}.bin`)),
        readFile(path.join(models, `${file}-weights_manifest.json`), 'utf8'),
      ]);
      const [group] = JSON.parse(manifest) as [{ weights: Tensors.io.WeightsManifestEntry[] }];
      const bytes = new Uint8Array(weights).buffer;
      library.nets[net as Net].loadFromWeightMap(
        tf.io.decodeWeights(bytes, group.weights) as unknown as FaceApi.tf.NamedTensorMap,
      );
    }),
  );
  const options = new library.SsdMobilenetv1Options({
    minConfidence: MIN_CONFIDENCE,
    maxResults: MAX_FACES,
  });

  return {
    async read(picture) {
      const { data, info } = await sharp(picture, { limitInputPixels: MAX_PIXELS })
        .rotate()
        .resize(LONGEST_SIDE, LONGEST_SIDE, { fit: 'inside', withoutEnlargement: true })
        .flatten()
        .toColourspace('srgb')
        .raw()
        .toBuffer({ resolveWithObject: true });
      const image = tf.tensor3d(
        new Uint8Array(data),
        [info.height, info.width, info.channels],
        'int32',
      );
      try {
        const found = await library
          .detectAllFaces(image as never, options)
          .withFaceLandmarks()
          .withFaceDescriptors();
        return found
          .map(({ detection, landmarks, descriptor }) => ({
            descriptor: Array.from(descriptor),
            turn: turnOf(landmarks.positions),
            size: detection.box.width / info.width,
          }))
          .toSorted((a, b) => b.size - a.size);
      } finally {
        image.dispose();
      }
    },
  };
}

/** Where the nose is between the eyes, as a part of the distance between them. */
function turnOf(points: ReadonlyArray<{ x: number; y: number }>): number {
  const [right, left] = OUTER_EYES.map((at) => points[at]!) as [
    { x: number; y: number },
    { x: number; y: number },
  ];
  const apart = Math.hypot(left.x - right.x, left.y - right.y);
  return apart === 0 ? 0 : (points[NOSE_TIP]!.x - (left.x + right.x) / 2) / apart;
}
