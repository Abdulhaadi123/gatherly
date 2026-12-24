import { ApiError } from '@gatherly/api-client';
import { useSyncExternalStore } from 'react';
import { api, request } from '@/lib/api';
import { type AudioLink, connectAudio } from './audio';

const path = (circleId: string) => ({ params: { path: { circleId } } });

export const fetchRoom = (circleId: string) =>
  request(() => api.GET('/v1/circles/{circleId}/voice', path(circleId)));
export type VoiceRoom = Awaited<ReturnType<typeof fetchRoom>>;

export interface VoiceSession {
  circleId: string;
  circleName: string;
  muted: boolean;
  room: VoiceRoom;
}

/** The server frees the place of a phone it has not heard from for 50 seconds. */
const HERE_EVERY_MS = 15_000;

/**
 * The voice room this phone is in, if any. It lives outside the screens: the talk goes on while
 * somebody looks around in the app.
 */
class Voice {
  private current: VoiceSession | null = null;
  private audio: AudioLink | null = null;
  private timer: ReturnType<typeof setInterval> | null = null;
  private readonly listeners = new Set<() => void>();

  get = (): VoiceSession | null => this.current;
  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  async join(circleId: string, circleName: string): Promise<void> {
    if (this.current && this.current.circleId !== circleId) await this.leave();
    const { room, audio } = await request(() =>
      api.POST('/v1/circles/{circleId}/voice/join', path(circleId)),
    );
    this.audio = await connectAudio(audio);
    this.audio.setMuted(true);
    this.show({ circleId, circleName, muted: true, room });
    this.timer ??= setInterval(() => void this.here().catch(() => undefined), HERE_EVERY_MS);
  }

  async setMuted(muted: boolean): Promise<void> {
    if (!this.current) return;
    // The microphone itself closes at once; the others hear of it from the server.
    this.audio?.setMuted(muted);
    this.show({ ...this.current, muted });
    await this.here();
  }

  /** "Still here", which also brings back who else is. */
  async here(): Promise<void> {
    const { current } = this;
    if (!current) return;
    try {
      const room = await request(() =>
        api.PUT('/v1/circles/{circleId}/voice/me', {
          ...path(current.circleId),
          body: { muted: current.muted },
        }),
      );
      if (this.current?.circleId === current.circleId) this.show({ ...this.current, room });
    } catch (error) {
      // Taken out by an admin, or no longer a member. A lost connection is tried again.
      if (error instanceof ApiError && [403, 404, 409].includes(error.status)) this.end();
      throw error;
    }
  }

  /**
   * Somebody came, left or was muted: read the room, and take over what an admin did to me.
   * False when that was to take me out.
   */
  async refresh(): Promise<boolean> {
    const { current } = this;
    if (!current) return true;
    const room = await fetchRoom(current.circleId);
    if (this.current?.circleId !== current.circleId) return true;
    if (!room.joined) {
      this.end();
      return false;
    }
    const muted = room.participants.find((p) => p.isMe)?.isMuted ?? current.muted;
    if (muted !== this.current.muted) this.audio?.setMuted(muted);
    this.show({ ...this.current, muted, room });
    return true;
  }

  async leave(): Promise<void> {
    const { current } = this;
    if (!current) return;
    this.end();
    await request(() => api.DELETE('/v1/circles/{circleId}/voice/me', path(current.circleId)));
  }

  /** Ends it on this phone only: signed out, or the server already did the rest. */
  end(): void {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    this.audio?.close();
    this.audio = null;
    this.show(null);
  }

  private show(next: VoiceSession | null): void {
    this.current = next;
    this.listeners.forEach((listener) => listener());
  }
}

export const voice = new Voice();
export const useVoice = () => useSyncExternalStore(voice.subscribe, voice.get, voice.get);
