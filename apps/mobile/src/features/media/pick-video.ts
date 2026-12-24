import { ApiError } from '@gatherly/api-client';
import { File, FileMode, UploadType } from 'expo-file-system';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';
import { createVideoPlayer } from 'expo-video';
import { Platform } from 'react-native';
import type { PickedFile, Picture, UploadTicket } from './upload';
import { cleanVideoFile } from './mp4-clean';
import { MAX_VIDEO_BYTES, MAX_VIDEO_SECONDS, videoTypeOf } from './video-rules';

export interface PickedVideo extends PickedFile {
  mimeType: 'video/mp4' | 'video/quicktime';
  sizeBytes: number;
  durationMs: number;
  /** A frame of the video, shown in the feed until someone presses play. */
  poster: Picture | null;
}

const reject = (code: string) => new ApiError(400, code, code);

/** Removes where and on what it was recorded from the picked copy. */
function clean(uri: string): boolean {
  const handle = new File(uri).open(FileMode.ReadWrite);
  try {
    return cleanVideoFile({
      size: handle.size ?? 0,
      read(offset, length) {
        handle.offset = offset;
        return handle.readBytesSync(length);
      },
      write(offset, bytes) {
        handle.offset = offset;
        handle.writeBytesSync(bytes);
      },
    });
  } finally {
    handle.close();
  }
}

async function posterOf(uri: string): Promise<PickedVideo['poster']> {
  // Android's frame grabber reads the path as written, without undoing the address's escapes.
  const player = createVideoPlayer(Platform.OS === 'android' ? decodeURIComponent(uri) : uri);
  try {
    const [frame] = await player.generateThumbnailsAsync(0.1, { maxWidth: 1080 });
    if (!frame) return null;
    const image = await ImageManipulator.manipulate(frame).renderAsync();
    const saved = await image.saveAsync({ compress: 0.7, format: SaveFormat.JPEG });
    return {
      uri: saved.uri,
      name: 'poster.jpg',
      mimeType: 'image/jpeg',
      sizeBytes: new File(saved.uri).size,
    };
  } finally {
    player.release();
  }
}

/** A video from the library, checked and cleaned, or null if the person backed out. */
export async function pickVideo(): Promise<PickedVideo | null> {
  const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['videos'] });
  const asset = result.assets?.[0];
  if (result.canceled || !asset) return null;

  if ((asset.duration ?? 0) > MAX_VIDEO_SECONDS * 1000) throw reject('video_too_long');
  const mimeType = videoTypeOf(asset.mimeType, asset.uri);
  if (!mimeType) throw reject('unsupported_video');
  const sizeBytes = asset.fileSize ?? new File(asset.uri).size;
  if (sizeBytes > MAX_VIDEO_BYTES) throw reject('video_too_large');
  if (!clean(asset.uri)) throw reject('unsupported_video');

  return {
    uri: asset.uri,
    name: mimeType === 'video/mp4' ? 'video.mp4' : 'video.mov',
    mimeType,
    sizeBytes,
    durationMs: Math.round(asset.duration ?? 0),
    // A video without a poster is still a video.
    poster: await posterOf(asset.uri).catch(() => null),
  };
}

/** A large file goes from disk straight to storage, without passing through the app's memory. */
async function streamToStorage(ticket: UploadTicket, file: PickedVideo): Promise<void> {
  const result = await new File(file.uri)
    .upload(ticket.url, {
      uploadType: UploadType.MULTIPART,
      fieldName: 'file',
      mimeType: file.mimeType,
      parameters: ticket.fields,
    })
    .catch(() => {
      throw new ApiError(0, 'network_error', 'The upload did not reach storage.');
    });
  if (result.status < 200 || result.status >= 300)
    throw new ApiError(result.status, 'upload_failed', 'The video could not be uploaded.');
}

/** Asks for a signed place for a video and sends it there. Returns its key. */
export async function uploadVideo(
  file: PickedVideo,
  askTicket: (body: {
    contentType: PickedVideo['mimeType'];
    sizeBytes: number;
  }) => Promise<UploadTicket & { key: string }>,
): Promise<string> {
  const ticket = await askTicket({ contentType: file.mimeType, sizeBytes: file.sizeBytes });
  await streamToStorage(ticket, file);
  return ticket.key;
}
