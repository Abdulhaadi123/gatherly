import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';
import { shrinkTo } from './photo-size';
import { type Picture, readLocalFile } from './upload';

/**
 * Opens the photo library (or the camera), lets the person crop, and returns the chosen picture (or
 * null if they backed out). With no `aspect` the picture is taken whole, as in a chat.
 *
 * The picture is always drawn again, also when it is small enough already: phones write the device and
 * often the place into the file, not every system removes that, and nobody should learn from a photo
 * where somebody lives. A large picture is made smaller on the way, because everyone pays for it in data.
 */
export async function pickPhoto(
  aspect: [number, number] | null = [1, 1],
  source: 'library' | 'camera' | 'selfie' = 'library',
): Promise<Picture | null> {
  const open =
    source === 'library' ? ImagePicker.launchImageLibraryAsync : ImagePicker.launchCameraAsync;
  const result = await open({
    mediaTypes: ['images'],
    ...(source === 'selfie' ? { cameraType: ImagePicker.CameraType.front } : {}),
    quality: 1, // compressed once, below
    allowsEditing: aspect !== null,
    aspect: aspect ?? undefined,
  });
  const asset = result.assets?.[0];
  if (result.canceled || !asset) return null;

  const picture = ImageManipulator.manipulate(asset.uri);
  const smaller = shrinkTo(asset.width, asset.height);
  if (smaller) picture.resize(smaller);
  const drawn = await picture.renderAsync();
  // Whole pictures are compressed harder: they are sent as they are, over mobile data.
  const saved = await drawn.saveAsync({
    compress: aspect ? 0.8 : 0.7,
    format: SaveFormat.JPEG,
  });
  return {
    uri: saved.uri,
    name: 'photo.jpg',
    mimeType: 'image/jpeg',
    sizeBytes: (await readLocalFile(saved.uri)).size,
  };
}
