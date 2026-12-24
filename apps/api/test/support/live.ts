import { WebSocket } from 'ws';

export type Heard = Record<string, unknown>;

/** A phone with the live connection open, which remembers what it hears. */
export function listenOn(url: string, token: string) {
  const socket = new WebSocket(url);
  const heard: Heard[] = [];
  let closedWith: number | null = null;
  socket.on('message', (data) =>
    heard.push(JSON.parse((data as Buffer).toString('utf8')) as Heard),
  );
  socket.on('close', (code) => (closedWith = code));
  const opened = new Promise<void>((resolve) => socket.on('open', () => resolve()));
  const until = async (match: (m: Heard) => boolean) => {
    for (let i = 0; i < 100; i++) {
      const found = heard.find(match);
      if (found) return found;
      await new Promise((r) => setTimeout(r, 20));
    }
    throw new Error(`Not heard. Got ${JSON.stringify(heard)}`);
  };
  const say = (message: object) => socket.send(JSON.stringify(message));
  return {
    socket,
    heard,
    until,
    say,
    closed: () => closedWith,
    async signIn() {
      await opened;
      say({ type: 'auth', token });
    },
    /** Signs in and opens a chat. */
    async enter(conversationId: string) {
      await opened;
      say({ type: 'auth', token });
      await until((m) => m.type === 'ready');
      say({ type: 'subscribe', conversationId });
      await until((m) => m.type === 'subscribed' && m.conversationId === conversationId);
    },
  };
}
