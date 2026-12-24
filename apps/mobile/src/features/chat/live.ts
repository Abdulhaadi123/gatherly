import { useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { API_URL } from '@/lib/public-api';
import { session } from '@/lib/session';
import type { Message } from './queries';

export type LiveEvent =
  /** The message comes along as anybody in the chat sees it: see `asSeenByMe`. */
  | { type: 'message' | 'changed'; conversationId: string; messageId: string; message: Message }
  | { type: 'typing'; conversationId: string; userId: string; name: string }
  | { type: 'read'; conversationId: string; userId: string; messageId: string }
  | { type: 'inbox'; conversationId: string }
  /** Something new behind the bell. */
  | { type: 'notice' }
  | { type: 'game'; conversationId: string; gameId: string; version: number }
  | { type: 'voice'; circleId: string }
  | { type: 'call'; callId: string; conversationId: string }
  /** From here on nothing said in this chat is missed. */
  | { type: 'subscribed'; conversationId: string }
  /** Said by this file after reconnecting: anything may have been missed. */
  | { type: 'resync' };

type Listener = (event: LiveEvent) => void;

const URL = `${API_URL.replace(/^http/, 'ws')}/ws`;
const MAX_WAIT_MS = 30_000;
/** In the background longer than this the connection is let go: a push says what is new from then on. */
const AWAY_MS = 30_000;

/**
 * One WebSocket for the whole app, opened while anything is listening. It signs in with the access
 * token, says which chats are open, and reconnects (waiting a little longer each time).
 */
export class LiveChat {
  private socket: WebSocket | null = null;
  private readonly listeners = new Set<Listener>();
  private readonly rooms = new Map<string, number>();
  private retry: ReturnType<typeof setTimeout> | null = null;
  private attempts = 0;
  private hadConnection = false;
  private awaySince: number | null = null;
  private sleep: ReturnType<typeof setTimeout> | null = null;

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

  /** This chat is on the screen (or under the one that is). */
  isOpen(conversationId: string): boolean {
    return this.rooms.has(conversationId);
  }

  typing(conversationId: string): void {
    this.send({ type: 'typing', conversationId });
  }

  /** The app went to the background, or came back to the front. */
  setActive(active: boolean): void {
    if (!active) {
      this.awaySince ??= Date.now();
      this.sleep ??= setTimeout(() => this.close(), AWAY_MS);
      return;
    }
    // A sleeping phone also stops the timer, and a connection that died meanwhile looks alive.
    if (this.isAsleep()) this.close();
    if (this.sleep) clearTimeout(this.sleep);
    this.sleep = null;
    this.awaySince = null;
    this.attempts = 0;
    void this.connect();
  }

  private isAsleep(): boolean {
    return this.awaySince !== null && Date.now() - this.awaySince >= AWAY_MS;
  }

  private close(): void {
    if (this.retry) clearTimeout(this.retry);
    this.retry = null;
    const socket = this.socket;
    this.socket = null;
    socket?.close();
  }

  private async connect(): Promise<void> {
    if (this.socket || this.listeners.size === 0 || this.isAsleep()) return;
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
    const event = JSON.parse(raw) as LiveEvent | { type: 'ready' };
    if (event.type === 'ready') {
      this.attempts = 0;
      for (const conversationId of this.rooms.keys())
        this.send({ type: 'subscribe', conversationId });
      if (this.hadConnection) this.emit({ type: 'resync' });
      this.hadConnection = true;
      return;
    }
    // Left again while the server was still letting us in.
    if (event.type === 'subscribed' && !this.rooms.has(event.conversationId))
      return this.send({ type: 'unsubscribe', conversationId: event.conversationId });
    this.emit(event);
  }

  private emit(event: LiveEvent): void {
    for (const listener of this.listeners) listener(event);
  }

  private send(message: object): void {
    if (this.socket?.readyState === WebSocket.OPEN) this.socket.send(JSON.stringify(message));
  }

  private later(): void {
    if (this.retry || this.listeners.size === 0) return;
    // Not all at the same moment: after a restart of the server everybody comes back.
    const wait = Math.min(1000 * 2 ** this.attempts, MAX_WAIT_MS) * (0.5 + Math.random() / 2);
    this.attempts += 1;
    this.retry = setTimeout(() => {
      this.retry = null;
      void this.connect();
    }, wait);
  }
}

export const live = new LiveChat();
AppState.addEventListener('change', (state) => live.setActive(state === 'active'));

/** Runs `onEvent` for every live event while the screen is mounted. */
export function useLive(onEvent: Listener): void {
  const handler = useRef(onEvent);
  useEffect(() => {
    handler.current = onEvent;
  });
  useEffect(() => live.listen((event) => handler.current(event)), []);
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
