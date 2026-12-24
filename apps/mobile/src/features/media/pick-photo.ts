import * as ImagePicker from 'expo-image-picker';
import { drawAgain } from './draw-again';
import { MAX_CUT_EDGE } from './photo-size';
import type { Picture } from './upload';

/**
 * Opens the photo library (or the camera), lets the person crop, and returns the chosen picture (or
 * null if they backed out). With no `aspect` the picture is taken whole, as in a chat.
 */
export async function pickPhoto(
  aspect: [number, number] | null = [1, 1],
  source: 'library' | 'camera' = 'library',
): Promise<Picture | null> {
  const open =
    source === 'library' ? ImagePicker.launchImageLibraryAsync : ImagePicker.launchCameraAsync;
  const result = await open({
    mediaTypes: ['images'],
    quality: 1, // compressed once, below
    allowsEditing: aspect !== null,
    aspect: aspect ?? undefined,
  });
  const asset = result.assets?.[0];
  if (result.canceled || !asset) return null;

  // Whole pictures are compressed harder: they are sent as they are, over mobile data.
  return drawAgain(asset, aspect ? { compress: 0.8, longest: MAX_CUT_EDGE } : { compress: 0.7 });
}
