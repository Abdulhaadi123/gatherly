import { ApiError } from '@gatherly/api-client';
import { useSyncExternalStore } from 'react';
import { i18n } from '@/i18n';
import { api, request } from '@/lib/api';
import { say } from '@/lib/say';
import { type AudioLink, connectAudio } from './audio';

const path = (circleId: string) => ({ params: { path: { circleId } } });

export const fetchRoom = (circleId: string) =>
  request(() => api.GET('/v1/circles/{circleId}/voice', path(circleId)));
export type VoiceRoom = Awaited<ReturnType<typeof fetchRoom>>;
/** The page of the room, as the router names it. */
export const voicePath = (circleId: string) => `/circles/${circleId}/voice`;
export const roomKey = (circleId: string) => ['circles', 'voice', circleId] as const;

export interface VoiceSession {
  circleId: string;
  circleName: string;
  muted: boolean;
  speaker: boolean;
  room: VoiceRoom;
  /** When the hour is over, by the clock of this phone. */
  until: number;
}

/** The server frees the place of a phone it has not heard from for 50 seconds. */
const HERE_EVERY_MS = 15_000;
const TALK_MS = 60 * 60_000;

/**
 * The voice room this phone is in, if any. It lives outside the screens: the talk goes on while
 * somebody looks around in the app.
 */
class Voice {
  private current: VoiceSession | null = null;
  private audio: AudioLink | null = null;
  private timer: ReturnType<typeof setInterval> | null = null;
  private bell: ReturnType<typeof setTimeout> | null = null;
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
    this.audio.setMuted(false);
    this.audio.setSpeaker(true);
    this.show({
      circleId,
      circleName,
      muted: false,
      speaker: true,
      room,
      until: Date.now() + TALK_MS,
    });
    this.take(room);
    this.timer ??= setInterval(() => void this.here().catch(() => undefined), HERE_EVERY_MS);
  }

  /** What the server says about the room: who is in it, and how long it still goes on. */
  private take(room: VoiceRoom, muted = this.current?.muted ?? false): void {
    if (!this.current) return;
    const said = Date.now() + (room.secondsLeft ?? 0) * 1000;
    // Every answer travels a little longer or shorter: that must not make the clock jump.
    const until = Math.abs(said - this.current.until) < 3000 ? this.current.until : said;
    this.show({ ...this.current, room, muted, until });
    if (this.bell) clearTimeout(this.bell);
    this.bell = setTimeout(
      () => void this.here().catch(() => undefined),
      Math.max(0, until - Date.now()) + 1000,
    );
  }

  setSpeaker(speaker: boolean): void {
    if (!this.current) return;
    this.audio?.setSpeaker(speaker);
    this.show({ ...this.current, speaker });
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
      if (this.current?.circleId === current.circleId) this.take(room);
    } catch (error) {
      // Taken out by an admin, no longer a member, or the hour is over. A lost connection is tried again.
      if (!(error instanceof ApiError && [403, 404, 409].includes(error.status))) throw error;
      if (this.current?.circleId === current.circleId) this.sentOut();
    }
  }

  /** Somebody came, left or was muted: read the room, and take over what an admin did to me. */
  async refresh(): Promise<void> {
    const { current } = this;
    if (!current) return;
    const room = await fetchRoom(current.circleId);
    if (this.current?.circleId !== current.circleId) return;
    if (!room.joined) return this.sentOut();
    const muted = room.participants.find((p) => p.isMe)?.isMuted ?? current.muted;
    if (muted !== this.current.muted) this.audio?.setMuted(muted);
    this.take(room, muted);
  }

  /** The place is gone and it was not my doing: say why. */
  private sentOut(): void {
    const over = (this.current?.until ?? Infinity) - Date.now() < 3000;
    this.end();
    say(i18n.t(over ? 'errors.voice_over' : 'voice.out'));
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
    if (this.bell) clearTimeout(this.bell);
    this.timer = null;
    this.bell = null;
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
