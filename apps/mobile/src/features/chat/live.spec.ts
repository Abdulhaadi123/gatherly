import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('react-native', () => ({ AppState: { addEventListener: () => ({ remove: () => {} }) } }));
vi.mock('@/lib/public-api', () => ({ API_URL: 'http://api.test' }));
vi.mock('@/lib/session', () => ({ session: { getAccessToken: async () => 'token' } }));

const { LiveChat } = await import('./live');

class FakeSocket {
  static readonly OPEN = 1;
  static all: FakeSocket[] = [];
  readyState = 0;
  sent: { type: string }[] = [];
  onopen?: () => void;
  onmessage?: (message: { data: string }) => void;
  onclose?: () => void;
  constructor(readonly url: string) {
    FakeSocket.all.push(this);
  }
  send(text: string) {
    this.sent.push(JSON.parse(text) as { type: string });
  }
  close() {
    this.readyState = 3;
    this.onclose?.();
  }
  /** The server lets the connection in. */
  ready() {
    this.readyState = 1;
    this.onopen?.();
    this.onmessage?.({ data: '{"type":"ready"}' });
  }
}
const sockets = FakeSocket.all;
const open = () => sockets.filter((socket) => socket.readyState !== 3).length;

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal('WebSocket', FakeSocket);
  sockets.length = 0;
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

async function connected() {
  const live = new LiveChat();
  const heard: string[] = [];
  const stop = live.listen((event) => heard.push(event.type));
  await vi.advanceTimersByTimeAsync(0);
  sockets[0]!.ready();
  return { live, heard, stop };
}

describe('the live connection', () => {
  it('is one for everybody, and closes with the last listener', async () => {
    const { live, stop } = await connected();
    const stopSecond = live.listen(() => {});
    await vi.advanceTimersByTimeAsync(0);
    expect(sockets).toHaveLength(1);
    expect(sockets[0]!.sent[0]).toEqual({ type: 'auth', token: 'token' });
    stop();
    expect(open()).toBe(1);
    stopSecond();
    expect(open()).toBe(0);
  });

  it('comes back by itself, enters the open chats again and says something may be missed', async () => {
    const { live, heard } = await connected();
    live.enter('chat-1');
    sockets[0]!.close();
    await vi.advanceTimersByTimeAsync(1000);
    expect(sockets).toHaveLength(2);
    sockets[1]!.ready();
    expect(sockets[1]!.sent).toContainEqual({ type: 'subscribe', conversationId: 'chat-1' });
    expect(heard).toEqual(['resync']);
  });

  it('says when a chat is really open, and leaves one that was closed meanwhile', async () => {
    const { live, heard } = await connected();
    const leave = live.enter('chat-1');
    expect(live.isOpen('chat-1')).toBe(true);
    const answer = () =>
      sockets[0]!.onmessage?.({ data: '{"type":"subscribed","conversationId":"chat-1"}' });
    answer();
    expect(heard).toEqual(['subscribed']);

    leave();
    sockets[0]!.sent.length = 0;
    answer();
    expect(heard).toEqual(['subscribed']);
    expect(sockets[0]!.sent).toEqual([{ type: 'unsubscribe', conversationId: 'chat-1' }]);
  });

  it('waits longer after each failure, and not everybody the same time', async () => {
    await connected();
    for (let failure = 0; failure < 8; failure++) {
      sockets.at(-1)!.close();
      const before = sockets.length;
      await vi.advanceTimersByTimeAsync(Math.min(500 * 2 ** failure, 15_000) - 1);
      expect(sockets).toHaveLength(before);
      await vi.advanceTimersByTimeAsync(30_000);
      expect(sockets).toHaveLength(before + 1);
    }
  });

  it('stays through a short look at another app', async () => {
    const { live } = await connected();
    live.setActive(false);
    await vi.advanceTimersByTimeAsync(20_000);
    live.setActive(true);
    await vi.advanceTimersByTimeAsync(60_000);
    expect(sockets).toHaveLength(1);
    expect(open()).toBe(1);
  });

  it('is let go in the background and opened again in front', async () => {
    const { live, heard } = await connected();
    live.setActive(false);
    await vi.advanceTimersByTimeAsync(300_000);
    expect(open()).toBe(0);
    expect(sockets).toHaveLength(1);
    live.setActive(true);
    await vi.advanceTimersByTimeAsync(0);
    sockets[1]!.ready();
    expect(heard).toEqual(['resync']);
  });

  it('does not trust a connection from before the phone slept', async () => {
    const { live } = await connected();
    live.setActive(false);
    // The phone stopped the timers too: only the clock has moved on.
    vi.setSystemTime(Date.now() + 600_000);
    live.setActive(true);
    await vi.advanceTimersByTimeAsync(0);
    expect(sockets).toHaveLength(2);
    expect(open()).toBe(1);
  });
});
