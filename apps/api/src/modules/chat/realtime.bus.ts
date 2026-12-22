import {
  Inject,
  Injectable,
  Logger,
  type OnModuleDestroy,
  type OnModuleInit,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { EventEmitter } from 'node:events';
import type { Redis } from 'ioredis';
import type { Env } from '../../config/env.schema.js';
import { REDIS } from '../../infrastructure/redis/redis.module.js';

/**
 * What travels to open apps. Deliberately only ids: the app then reads through the API, which
 * applies blocks and permissions, so nothing private can leak through the socket.
 */
export type LiveEvent =
  | { type: 'message' | 'changed'; conversationId: string; messageId: string }
  | { type: 'typing'; conversationId: string; userId: string; name: string }
  | { type: 'read'; conversationId: string; userId: string; messageId: string }
  | { type: 'inbox'; conversationId: string };

export interface Envelope {
  /** People who have this conversation open. */
  room?: string;
  /** People to reach wherever they are in the app. */
  userIds?: string[];
  /** Someone who is no longer in the room and must stop hearing it. */
  kick?: { room: string; userId: string };
  event?: LiveEvent;
}

const CHANNEL = 'gatherly:live';

/**
 * Carries events between API processes. With one process it stays in memory; with several,
 * `REALTIME_BUS=redis` sends them through Redis pub/sub.
 */
@Injectable()
export class RealtimeBus implements OnModuleInit, OnModuleDestroy {
  private readonly local = new EventEmitter();
  private readonly logger = new Logger(RealtimeBus.name);
  private subscriber: Redis | null = null;
  private readonly viaRedis: boolean;

  constructor(
    config: ConfigService<Env, true>,
    @Inject(REDIS) private readonly redis: Redis,
  ) {
    this.viaRedis = config.get('REALTIME_BUS', { infer: true }) === 'redis';
  }

  async onModuleInit(): Promise<void> {
    if (!this.viaRedis) return;
    this.subscriber = this.redis.duplicate();
    this.subscriber.on('message', (_channel, raw) => {
      try {
        this.local.emit('event', JSON.parse(raw) as Envelope);
      } catch (error) {
        this.logger.warn(`Unreadable live event: ${String(error)}`);
      }
    });
    await this.subscriber.subscribe(CHANNEL);
  }

  async onModuleDestroy(): Promise<void> {
    await this.subscriber?.quit();
    this.local.removeAllListeners();
  }

  publish(envelope: Envelope): void {
    if (!this.viaRedis) {
      this.local.emit('event', envelope);
      return;
    }
    // A lost signal only delays an update until the next refresh: never fail the request for it.
    this.redis
      .publish(CHANNEL, JSON.stringify(envelope))
      .catch((error: unknown) => this.logger.warn(`Live event not sent: ${String(error)}`));
  }

  onEvent(listener: (envelope: Envelope) => void): void {
    this.local.on('event', listener);
  }
}
