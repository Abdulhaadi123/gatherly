import { ApiError } from '@gatherly/api-client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const server = vi.hoisted(() => ({
  POST: vi.fn(),
  PUT: vi.fn(),
  GET: vi.fn(),
  DELETE: vi.fn(),
}));
const say = vi.hoisted(() => vi.fn());
vi.mock('@/lib/api', () => ({ api: server, request: (call: () => unknown) => call() }));
vi.mock('@/lib/say', () => ({ say }));
vi.mock('@/i18n', () => ({ i18n: { t: (key: string) => key } }));

const { voice } = await import('./session');

const room = (secondsLeft: number, joined = true, isMuted = false) => ({
  participants: joined ? [{ user: { id: 'me' }, isMe: true, isMuted, isHost: true }] : [],
  joined,
  secondsLeft,
  max: 10,
});
const HOUR = 3600;

beforeEach(async () => {
  vi.useFakeTimers();
  server.POST.mockResolvedValue({ room: room(HOUR), audio: null });
  server.PUT.mockImplementation(async () => room(HOUR));
  await voice.join('c1', 'Walkers');
});
afterEach(() => {
  voice.end();
  vi.useRealTimers();
  vi.clearAllMocks();
});

describe('the voice room this phone is in', () => {
  it('opens with the microphone and the speaker on, for an hour', () => {
    const now = voice.get();
    expect(now).toMatchObject({ circleId: 'c1', muted: false, speaker: true });
    expect((now?.until ?? 0) - Date.now()).toBe(HOUR * 1000);
  });

  it('says "still here", and its clock does not jump with every slow answer', async () => {
    const until = voice.get()?.until;
    server.PUT.mockResolvedValue(room(HOUR - 14));
    await vi.advanceTimersByTimeAsync(15_000);
    expect(server.PUT).toHaveBeenCalledTimes(1);
    expect(voice.get()?.until).toBe(until);
    // A real difference is taken over: another talk, or a phone that slept.
    server.PUT.mockResolvedValue(room(600));
    await vi.advanceTimersByTimeAsync(15_000);
    expect((voice.get()?.until ?? 0) - Date.now()).toBe(600_000);
  });

  it('asks the server when the hour is over, and says that it is', async () => {
    server.PUT.mockResolvedValue(room(5));
    await voice.here();
    server.PUT.mockRejectedValue(new ApiError(409, 'voice_over', ''));
    await vi.advanceTimersByTimeAsync(6000);
    expect(voice.get()).toBeNull();
    expect(say).toHaveBeenCalledExactlyOnceWith('errors.voice_over');
  });

  it('takes over what an admin did: muted, and then taken out', async () => {
    server.GET.mockResolvedValue(room(HOUR, true, true));
    await voice.refresh();
    expect(voice.get()?.muted).toBe(true);
    server.GET.mockResolvedValue(room(HOUR, false));
    await voice.refresh();
    expect(voice.get()).toBeNull();
    expect(say).toHaveBeenCalledExactlyOnceWith('voice.out');
  });

  it('stays in when only the connection was lost', async () => {
    server.PUT.mockRejectedValue(new Error('offline'));
    await vi.advanceTimersByTimeAsync(15_000);
    expect(voice.get()).not.toBeNull();
    expect(say).not.toHaveBeenCalled();
  });
});
