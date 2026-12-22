import { useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { API_URL } from '@/lib/public-api';
import { session } from '@/lib/session';

export type LiveEvent =
  | { type: 'message' | 'changed'; conversationId: string; messageId: string }
  | { type: 'typing'; conversationId: string; userId: string; name: string }
  | { type: 'read'; conversationId: string; userId: string; messageId: string }
  | { type: 'inbox'; conversationId: string }
  /** Said by this file after reconnecting: anything may have been missed. */
  | { type: 'resync' };

type Listener = (event: LiveEvent) => void;

const URL = `${API_URL.replace(/^http/, 'ws')}/ws`;
const MAX_WAIT_MS = 30_000;

/**
 * One WebSocket for the whole app, opened while anything is listening. It signs in with the access
 * token, says which chats are open, and reconnects (waiting a little longer each time).
 */
class LiveChat {
  private socket: WebSocket | null = null;
  private readonly listeners = new Set<Listener>();
  private readonly rooms = new Map<string, number>();
  private retry: ReturnType<typeof setTimeout> | null = null;
  private attempts = 0;
  private hadConnection = false;

  listen(listener: Listener): () => void {
    this.listeners.add(listener);
    void this.connect();
    return () => {
      this.listeners.delete(listener);
      if (this.listeners.size === 0) this.close();
    };
  }

  enter(conversationId: string): () => void {
    this.rooms.set(conversationId, (this.rooms.get(conversationId) ?? 0) + 1);
    this.send({ type: 'subscribe', conversationId });
    return () => {
      const left = (this.rooms.get(conversationId) ?? 1) - 1;
      if (left > 0) return void this.rooms.set(conversationId, left);
      this.rooms.delete(conversationId);
      this.send({ type: 'unsubscribe', conversationId });
    };
  }

  typing(conversationId: string): void {
    this.send({ type: 'typing', conversationId });
  }

  /** Called when the app comes back to the front. */
  wake(): void {
    if (this.listeners.size > 0 && !this.socket) void this.connect();
  }

  close(): void {
    if (this.retry) clearTimeout(this.retry);
    this.retry = null;
    const socket = this.socket;
    this.socket = null;
    socket?.close();
  }

  private async connect(): Promise<void> {
    if (this.socket || this.listeners.size === 0) return;
    const token = await session.getAccessToken();
    // Someone else may have connected while the token was being fetched.
    if (!token || this.socket || this.listeners.size === 0) return;
    const socket = new WebSocket(URL);
    this.socket = socket;
    socket.onopen = () => socket.send(JSON.stringify({ type: 'auth', token }));
    socket.onmessage = (message) => this.receive(String(message.data));
    socket.onclose = () => {
      if (this.socket !== socket) return;
      this.socket = null;
      this.later();
    };
    socket.onerror = () => socket.close();
  }

  private receive(raw: string): void {
    const event = JSON.parse(raw) as LiveEvent | { type: 'ready' } | { type: 'subscribed' };
    if (event.type === 'ready') {
      this.attempts = 0;
      for (const conversationId of this.rooms.keys())
        this.send({ type: 'subscribe', conversationId });
      if (this.hadConnection) this.emit({ type: 'resync' });
      this.hadConnection = true;
      return;
    }
    if (event.type !== 'subscribed') this.emit(event);
  }

  private emit(event: LiveEvent): void {
    for (const listener of this.listeners) listener(event);
  }

  private send(message: object): void {
    if (this.socket?.readyState === WebSocket.OPEN) this.socket.send(JSON.stringify(message));
  }

  private later(): void {
    if (this.retry || this.listeners.size === 0) return;
    const wait = Math.min(1000 * 2 ** this.attempts, MAX_WAIT_MS);
    this.attempts += 1;
    this.retry = setTimeout(() => {
      this.retry = null;
      void this.connect();
    }, wait);
  }
}

export const live = new LiveChat();

/** Runs `onEvent` for every live event while the screen is mounted. */
export function useLive(onEvent: Listener): void {
  const handler = useRef(onEvent);
  useEffect(() => {
    handler.current = onEvent;
  });
  useEffect(() => {
    const stop = live.listen((event) => handler.current(event));
    const app = AppState.addEventListener('change', (state) => {
      if (state === 'active') live.wake();
    });
    return () => {
      app.remove();
      stop();
    };
  }, []);
}

/** Who is typing in a chat right now; each name fades after a few seconds. */
export function useTyping(conversationId: string): [string[], (event: LiveEvent) => void] {
  const [typing, setTyping] = useState<Record<string, { name: string; until: number }>>({});
  useEffect(() => {
    if (Object.keys(typing).length === 0) return;
    const timer = setTimeout(() => {
      const now = Date.now();
      setTyping((t) => Object.fromEntries(Object.entries(t).filter(([, v]) => v.until > now)));
    }, 1000);
    return () => clearTimeout(timer);
  }, [typing]);
  const note = (event: LiveEvent) => {
    if (event.type !== 'typing' || event.conversationId !== conversationId) return;
    setTyping((t) => ({
      ...t,
      [event.userId]: { name: event.name, until: Date.now() + 3500 },
    }));
  };
  return [Object.values(typing).map((v) => v.name), note];
}
