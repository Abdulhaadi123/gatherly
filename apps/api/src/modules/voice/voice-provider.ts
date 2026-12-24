import { Injectable, Logger, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { SignJWT } from 'jose';
import type { Env } from '../../config/env.schema.js';

/** What a phone needs to connect to the media server. */
export interface AudioPass {
  provider: 'livekit';
  url: string;
  token: string;
}

/** How long a pass opens the door. Whoever is inside stays connected after that. */
const PASS_TTL = '10m';
const TIMEOUT_MS = 5000;

/**
 * The media server that carries the sound. Who may be in a room, and who is, is decided and kept by
 * us; the provider only gets a room name and a person's id.
 *
 *  - `none`     no provider yet: the rooms say so and cannot be joined
 *  - `demo`     rooms work, without sound (development)
 *  - `livekit`  LiveKit Cloud or an own LiveKit server
 */
@Injectable()
export class VoiceProvider {
  private readonly logger = new Logger(VoiceProvider.name);
  private readonly kind: Env['VOICE_PROVIDER'];
  private readonly url: string;
  private readonly key: string;
  private readonly secret: Uint8Array;

  constructor(config: ConfigService<Env, true>) {
    this.kind = config.get('VOICE_PROVIDER', { infer: true });
    this.url = config.get('LIVEKIT_URL', { infer: true }) ?? '';
    this.key = config.get('LIVEKIT_API_KEY', { infer: true }) ?? '';
    this.secret = new TextEncoder().encode(config.get('LIVEKIT_API_SECRET', { infer: true }) ?? '');
  }

  get available(): boolean {
    return this.kind !== 'none';
  }

  async pass(room: string, userId: string, name: string): Promise<AudioPass | null> {
    if (!this.available)
      throw new ServiceUnavailableException({
        code: 'voice_unavailable',
        message: 'Voice rooms are not open yet.',
      });
    if (this.kind !== 'livekit') return null;
    const token = await this.sign(userId, {
      name,
      video: { roomJoin: true, room, canPublish: true, canSubscribe: true, canPublishData: false },
    });
    return { provider: 'livekit', url: this.url, token };
  }

  /** Opens or closes somebody's microphone on the server, whatever their phone says. */
  async allowMicrophone(room: string, userId: string, allowed: boolean): Promise<void> {
    await this.command('UpdateParticipant', room, {
      room,
      identity: userId,
      permission: { can_subscribe: true, can_publish: allowed },
    });
  }

  async remove(room: string, userId: string): Promise<void> {
    await this.command('RemoveParticipant', room, { room, identity: userId });
  }

  private sign(subject: string | null, claims: Record<string, unknown>): Promise<string> {
    const jwt = new SignJWT(claims)
      .setProtectedHeader({ alg: 'HS256', typ: 'JWT' })
      .setIssuer(this.key)
      .setNotBefore('0s')
      .setExpirationTime(PASS_TTL);
    if (subject) jwt.setSubject(subject);
    return jwt.sign(this.secret);
  }

  /** Our own list already changed; if the media server cannot be told, that is logged, not fatal. */
  private async command(method: string, room: string, body: object): Promise<void> {
    if (this.kind !== 'livekit') return;
    try {
      const token = await this.sign(null, { video: { roomAdmin: true, room } });
      const response = await fetch(
        `${this.url.replace(/^ws/, 'http').replace(/\/$/, '')}/twirp/livekit.RoomService/${method}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
          body: JSON.stringify(body),
          signal: AbortSignal.timeout(TIMEOUT_MS),
        },
      );
      // Not found: this person never got as far as connecting.
      if (!response.ok && response.status !== 404)
        this.logger.warn(`${method} answered ${response.status}`);
    } catch (error) {
      this.logger.warn(`${method} failed: ${String(error)}`);
    }
  }
}
