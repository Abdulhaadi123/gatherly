import {
  Injectable,
  Logger,
  type OnApplicationBootstrap,
  type OnModuleDestroy,
} from '@nestjs/common';
import { HttpAdapterHost } from '@nestjs/core';
import type { Server } from 'node:http';
import { type RawData, WebSocket, WebSocketServer } from 'ws';
import { z } from 'zod';
import { PrismaService } from '../../infrastructure/prisma/prisma.service.js';
import { TokenService } from '../auth/token.service.js';
import { UserStateService } from '../auth/user-state.service.js';
import { ChatAccessService } from './chat-access.service.js';
import { type Envelope, type LiveEvent, RealtimeBus } from './realtime.bus.js';

export const SOCKET_PATH = '/ws';
const AUTH_WINDOW_MS = 10_000;
const HEARTBEAT_MS = 30_000;
const TYPING_EVERY_MS = 2_000;
const MAX_ROOMS = 20;

const incoming = z.discriminatedUnion('type', [
  z.object({ type: z.literal('auth'), token: z.string().max(4000) }),
  z.object({ type: z.literal('subscribe'), conversationId: z.uuid() }),
  z.object({ type: z.literal('unsubscribe'), conversationId: z.uuid() }),
  z.object({ type: z.literal('typing'), conversationId: z.uuid() }),
]);

interface Client {
  socket: WebSocket;
  userId: string | null;
  sessionId: string;
  name: string;
  rooms: Set<string>;
  alive: boolean;
  typedAt: number;
}

/**
 * The live side of chat. The app signs in with the same access token as the API (sent as the first
 * message, never in the address), says which chats it has open, and gets short signals.
 */
@Injectable()
export class ChatGateway implements OnApplicationBootstrap, OnModuleDestroy {
  private readonly logger = new Logger(ChatGateway.name);
  private server: WebSocketServer | null = null;
  private heartbeat: NodeJS.Timeout | null = null;
  private readonly clients = new Set<Client>();
  private readonly byUser = new Map<string, Set<Client>>();
  private readonly byRoom = new Map<string, Set<Client>>();

  constructor(
    private readonly host: HttpAdapterHost,
    private readonly tokens: TokenService,
    private readonly states: UserStateService,
    private readonly access: ChatAccessService,
    private readonly prisma: PrismaService,
    private readonly bus: RealtimeBus,
  ) {}

  onApplicationBootstrap(): void {
    // Absent when the app is only booted to write the OpenAPI file.
    const http = this.host.httpAdapter?.getHttpServer() as Server | undefined;
    if (!http) return;
    this.server = new WebSocketServer({ server: http, path: SOCKET_PATH, maxPayload: 8192 });
    this.server.on('connection', (socket) => this.accept(socket));
    this.bus.onEvent((envelope) => this.deliver(envelope));
    this.heartbeat = setInterval(() => void this.beat(), HEARTBEAT_MS);
    this.heartbeat.unref();
  }

  onModuleDestroy(): void {
    if (this.heartbeat) clearInterval(this.heartbeat);
    for (const client of this.clients) client.socket.terminate();
    this.server?.close();
  }

  private accept(socket: WebSocket): void {
    const client: Client = {
      socket,
      userId: null,
      sessionId: '',
      name: '',
      rooms: new Set(),
      alive: true,
      typedAt: 0,
    };
    this.clients.add(client);
    const deadline = setTimeout(() => {
      if (!client.userId) socket.close(4401, 'sign in first');
    }, AUTH_WINDOW_MS);
    deadline.unref();
    socket.on('pong', () => (client.alive = true));
    socket.on('error', () => socket.terminate());
    socket.on('close', () => {
      clearTimeout(deadline);
      this.drop(client);
    });
    socket.on('message', (data) => {
      this.handle(client, data).catch((error: unknown) => {
        this.logger.debug(`Socket message refused: ${String(error)}`);
      });
    });
  }

  private async handle(client: Client, data: RawData): Promise<void> {
    const parsed = incoming.safeParse(JSON.parse((data as Buffer).toString('utf8')));
    if (!parsed.success) return;
    const message = parsed.data;

    if (message.type === 'auth') {
      await this.signIn(client, message.token);
      return;
    }
    if (!client.userId) return;
    if (message.type === 'unsubscribe') {
      this.leave(client, message.conversationId);
      return;
    }
    if (message.type === 'subscribe') {
      if (client.rooms.size >= MAX_ROOMS) return;
      // Throws for someone who is not in the chat.
      await this.access.room(client.userId, message.conversationId);
      client.rooms.add(message.conversationId);
      addTo(this.byRoom, message.conversationId, client);
      this.send(client, { type: 'subscribed', conversationId: message.conversationId });
      return;
    }
    const now = Date.now();
    if (!client.rooms.has(message.conversationId) || now - client.typedAt < TYPING_EVERY_MS) return;
    client.typedAt = now;
    this.bus.publish({
      room: message.conversationId,
      event: {
        type: 'typing',
        conversationId: message.conversationId,
        userId: client.userId,
        name: client.name,
      },
    });
  }

  private async signIn(client: Client, token: string): Promise<void> {
    try {
      const { userId, sessionId } = await this.tokens.verifyAccessToken(token);
      const state = await this.states.get(userId);
      if ((await this.tokens.isSessionRevoked(sessionId)) || state?.status !== 'ACTIVE')
        throw new Error('not allowed');
      const user = await this.prisma.user.update({
        where: { id: userId },
        data: { lastActiveAt: new Date() },
        select: { displayName: true },
      });
      client.userId = userId;
      client.sessionId = sessionId;
      client.name = user.displayName;
      addTo(this.byUser, userId, client);
      this.send(client, { type: 'ready' });
    } catch {
      client.socket.close(4401, 'sign in again');
    }
  }

  private deliver(envelope: Envelope): void {
    if (envelope.kick) {
      for (const client of this.byUser.get(envelope.kick.userId) ?? [])
        this.leave(client, envelope.kick.room);
    }
    const event = envelope.event;
    if (!event) return;
    const targets = new Set<Client>(envelope.room ? (this.byRoom.get(envelope.room) ?? []) : []);
    for (const userId of envelope.userIds ?? [])
      for (const client of this.byUser.get(userId) ?? []) targets.add(client);
    for (const client of targets) {
      // Nobody hears their own typing.
      if (event.type === 'typing' && event.userId === client.userId) continue;
      this.send(client, event);
    }
  }

  private send(client: Client, message: LiveEvent | { type: string; conversationId?: string }) {
    if (client.socket.readyState === WebSocket.OPEN) client.socket.send(JSON.stringify(message));
  }

  private leave(client: Client, room: string): void {
    client.rooms.delete(room);
    removeFrom(this.byRoom, room, client);
  }

  private drop(client: Client): void {
    for (const room of client.rooms) removeFrom(this.byRoom, room, client);
    if (client.userId) {
      removeFrom(this.byUser, client.userId, client);
      void this.seen([client.userId]);
    }
    this.clients.delete(client);
  }

  /** Drops dead sockets and signed-out sessions, and keeps "active now" fresh. */
  private async beat(): Promise<void> {
    const online: string[] = [];
    for (const client of this.clients) {
      if (!client.alive) {
        client.socket.terminate();
        continue;
      }
      client.alive = false;
      client.socket.ping();
      if (!client.userId) continue;
      if (await this.tokens.isSessionRevoked(client.sessionId))
        client.socket.close(4401, 'signed out');
      else online.push(client.userId);
    }
    await this.seen(online);
  }

  private async seen(userIds: string[]): Promise<void> {
    if (userIds.length === 0) return;
    await this.prisma.user
      .updateMany({ where: { id: { in: userIds } }, data: { lastActiveAt: new Date() } })
      .catch(() => undefined);
  }
}

function addTo(map: Map<string, Set<Client>>, key: string, client: Client) {
  const set = map.get(key) ?? new Set<Client>();
  set.add(client);
  map.set(key, set);
}

function removeFrom(map: Map<string, Set<Client>>, key: string, client: Client) {
  const set = map.get(key);
  set?.delete(client);
  if (set?.size === 0) map.delete(key);
}
