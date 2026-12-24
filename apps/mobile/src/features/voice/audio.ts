/** What the server hands out for the media server; null when it runs without one. */
export type AudioPass = { provider: 'livekit'; url: string; token: string } | null;

/** The open line of this phone to a voice room. */
export interface AudioLink {
  setMuted: (muted: boolean) => void;
  /** Loud, or at the ear. */
  setSpeaker: (on: boolean) => void;
  close: () => void;
}

/**
 * The one place where the sound is connected. The media library (`@livekit/react-native`) is native
 * code, which Expo Go cannot load: it is added here together with the first own build of the app
 * and the LiveKit keys (docs/adr/0007). Until then a room has its people, but no sound.
 */
export const hasSound = false;

export async function connectAudio(_pass: AudioPass): Promise<AudioLink> {
  return { setMuted: () => undefined, setSpeaker: () => undefined, close: () => undefined };
}
