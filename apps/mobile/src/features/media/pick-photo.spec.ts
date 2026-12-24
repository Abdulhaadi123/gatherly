import { beforeEach, describe, expect, it, vi } from 'vitest';

const { resize, launch } = vi.hoisted(() => ({ resize: vi.fn(), launch: vi.fn() }));

vi.mock('expo-image-picker', () => ({
  launchImageLibraryAsync: launch,
  launchCameraAsync: launch,
  CameraType: { front: 'front' },
}));
vi.mock('expo-image-manipulator', () => ({
  SaveFormat: { JPEG: 'jpeg' },
  ImageManipulator: {
    manipulate: () => ({
      resize,
      renderAsync: async () => ({ saveAsync: async () => ({ uri: 'file:///drawn-again.jpg' }) }),
    }),
  },
}));
vi.mock('./upload', () => ({ readLocalFile: async () => ({ size: 1234 }) }));

const { pickPhoto } = await import('./pick-photo');

const chosen = (width: number, height: number) =>
  launch.mockResolvedValue({
    canceled: false,
    assets: [{ uri: 'file:///with-location.png', width, height, mimeType: 'image/png' }],
  });

describe('pickPhoto', () => {
  beforeEach(() => vi.clearAllMocks());

  it('never hands over the file from the phone, however small: it carries the place it was taken', async () => {
    chosen(800, 600);
    expect(await pickPhoto()).toEqual({
      uri: 'file:///drawn-again.jpg',
      name: 'photo.jpg',
      mimeType: 'image/jpeg',
      sizeBytes: 1234,
    });
    expect(resize).not.toHaveBeenCalled();
  });

  it('makes a large picture smaller on the way', async () => {
    chosen(4000, 3000);
    expect((await pickPhoto(null))?.uri).toBe('file:///drawn-again.jpg');
    expect(resize).toHaveBeenCalledWith({ width: 1920 });
  });

  it('returns nothing when the person backs out', async () => {
    launch.mockResolvedValue({ canceled: true, assets: null });
    expect(await pickPhoto()).toBeNull();
  });
});
