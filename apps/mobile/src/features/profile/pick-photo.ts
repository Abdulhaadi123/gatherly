import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';
import { shrinkTo } from './photo-size';
import { type PickedFile, readLocalFile } from './upload';

/**
 * Opens the photo library (or the camera), lets the person crop, and returns the chosen file (or null
 * if they backed out). With no `aspect` the picture is taken whole, as in a chat. A camera picture is
 * made smaller before it is sent: nothing shows it at full size, and everyone pays for it in data.
 */
export async function pickPhoto(
  aspect: [number, number] | null = [1, 1],
  source: 'library' | 'camera' = 'library',
): Promise<(PickedFile & { sizeBytes: number }) | null> {
  const open =
    source === 'camera' ? ImagePicker.launchCameraAsync : ImagePicker.launchImageLibraryAsync;
  const result = await open({
    mediaTypes: ['images'],
    // Whole pictures are compressed harder: they are sent as they are, over mobile data.
    quality: aspect ? 0.85 : 0.7,
    allowsEditing: aspect !== null,
    aspect: aspect ?? undefined,
  });
  const asset = result.assets?.[0];
  if (result.canceled || !asset) return null;

  const resize = shrinkTo(asset.width, asset.height);
  if (resize) {
    const image = await ImageManipulator.manipulate(asset.uri).resize(resize).renderAsync();
    const small = await image.saveAsync({ compress: 0.8, format: SaveFormat.JPEG });
    return {
      uri: small.uri,
      name: 'photo.jpg',
      mimeType: 'image/jpeg',
      sizeBytes: (await readLocalFile(small.uri)).size,
    };
  }
  // Some pickers do not report the size; measure it so the server can enforce its limit up front.
  const sizeBytes = asset.fileSize ?? (await readLocalFile(asset.uri)).size;
  return {
    uri: asset.uri,
    name: asset.fileName ?? 'photo.jpg',
    mimeType: asset.mimeType ?? 'image/jpeg',
    sizeBytes,
  };
}
