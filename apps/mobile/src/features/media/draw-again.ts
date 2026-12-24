import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { shrinkTo } from './photo-size';
import { type Picture, readLocalFile } from './upload';

/**
 * Draws a picture again as a JPEG, smaller if its longest side is above `longest`. This is done also
 * when it is small enough already: phones write the device and often the place into the file, not
 * every system removes that, and nobody should learn from a photo where somebody lives.
 */
export async function drawAgain(
  taken: { uri: string; width: number; height: number },
  { compress, longest }: { compress: number; longest?: number },
): Promise<Picture> {
  const picture = ImageManipulator.manipulate(taken.uri);
  const smaller = shrinkTo(taken.width, taken.height, longest);
  if (smaller) picture.resize(smaller);
  const drawn = await picture.renderAsync();
  const saved = await drawn.saveAsync({ compress, format: SaveFormat.JPEG });
  return {
    uri: saved.uri,
    name: 'photo.jpg',
    mimeType: 'image/jpeg',
    sizeBytes: (await readLocalFile(saved.uri)).size,
  };
}
