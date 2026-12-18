import * as ImagePicker from 'expo-image-picker';
import { type PickedFile, readLocalFile } from './upload';

/**
 * Opens the photo library, lets the person crop to a square, and returns the chosen file (or null if
 * they backed out). Used by the profile photo grid and by the sign-up photo step.
 */
export async function pickPhoto(
  aspect: [number, number] = [1, 1],
): Promise<(PickedFile & { sizeBytes: number }) | null> {
  const result = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ['images'],
    quality: 0.85,
    allowsEditing: true,
    aspect,
  });
  const asset = result.assets?.[0];
  if (result.canceled || !asset) return null;
  // Some pickers do not report the size; measure it so the server can enforce its limit up front.
  const sizeBytes = asset.fileSize ?? (await readLocalFile(asset.uri)).size;
  return {
    uri: asset.uri,
    name: asset.fileName ?? 'photo.jpg',
    mimeType: asset.mimeType ?? 'image/jpeg',
    sizeBytes,
  };
}
