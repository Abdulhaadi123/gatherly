import sharp from 'sharp';

/** Sharp in the largest round picture of the app (132 points) on an ordinary phone. */
const SIDE = 384;
/** Above this a small file can hold a picture that fills the memory. */
const MAX_PIXELS = 40_000_000;

export const SMALL_PICTURE_TYPE = 'image/webp';

/** Where the small copy of a picture lives: beside it. */
export const smallKeyOf = (key: string): string => key.replace(/\.\w+$/, '-small.webp');

/** A square copy of a picture for lists, some 20 KB. Null when the file is not a picture at all. */
export async function smallPicture(picture: Buffer): Promise<Buffer | null> {
  try {
    return await sharp(picture, { limitInputPixels: MAX_PIXELS })
      .rotate()
      .resize(SIDE, SIDE, { fit: 'cover', withoutEnlargement: true })
      .webp({ quality: 76 })
      .toBuffer();
  } catch {
    return null;
  }
}
