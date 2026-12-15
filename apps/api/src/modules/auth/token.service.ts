import { Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { SignJWT, errors, jwtVerify } from 'jose';
import type { ClientInfo } from '../../common/http/client-info.decorator.js';
import { randomToken, sha256Hex } from '../../common/crypto/tokens.js';
import type { Env } from '../../config/env.schema.js';
import { CacheService } from '../../infrastructure/cache/cache.service.js';
import { PrismaService } from '../../infrastructure/prisma/prisma.service.js';
import type { TokenPair } from './auth.schemas.js';

const ISSUER = 'gatherly-api';
const AUDIENCE = 'gatherly-app';
/** A phone that lost a response may retry its old refresh token for a moment without being treated as a thief. */
const REFRESH_REUSE_GRACE_MS = 10_000;
/** More sessions than this and the oldest are signed out (bounded storage, bounded revocation work). */
const MAX_ACTIVE_SESSIONS = 20;

export const revokedSessionKey = (sessionId: string) => `revoked:sid:${sessionId}`;

@Injectable()
export class TokenService {
  private readonly key: Uint8Array;
  private readonly accessTtl: number;
  private readonly refreshTtlMs: number;

  constructor(
    config: ConfigService<Env, true>,
    private readonly prisma: PrismaService,
    private readonly cache: CacheService,
  ) {
    this.key = new TextEncoder().encode(config.get('JWT_ACCESS_SECRET', { infer: true }));
    this.accessTtl = config.get('ACCESS_TOKEN_TTL_SECONDS', { infer: true });
    this.refreshTtlMs = config.get('REFRESH_TOKEN_TTL_DAYS', { infer: true }) * 86_400_000;
  }

  /** Creates a session and returns the first token pair. */
  async startSession(userId: string, client: ClientInfo): Promise<TokenPair> {
    const refreshToken = randomToken();
    const session = await this.prisma.session.create({
      data: {
        userId,
        tokenHash: sha256Hex(refreshToken),
        ip: client.ip,
        userAgent: client.userAgent,
        expiresAt: new Date(Date.now() + this.refreshTtlMs),
      },
      select: { id: true },
    });
    await this.enforceSessionCap(userId);
    return this.pair(userId, session.id, refreshToken);
  }

  /**
   * Exchanges a refresh token for a new pair and retires the old one (rotation).
   * Presenting an already-used token after the grace window means it was stolen: every session of that
   * user is signed out.
   */
  async rotate(
    refreshToken: string,
    client: ClientInfo,
  ): Promise<{ userId: string; tokens: TokenPair }> {
    const session = await this.prisma.session.findUnique({
      where: { tokenHash: sha256Hex(refreshToken) },
    });
    if (!session) throw this.invalidRefresh();

    if (session.revokedAt) {
      if (Date.now() - session.revokedAt.getTime() > REFRESH_REUSE_GRACE_MS) {
        await this.revokeAllSessions(session.userId);
      }
      throw this.invalidRefresh();
    }
    if (session.expiresAt.getTime() <= Date.now()) throw this.invalidRefresh();

    const nextRefresh = randomToken();
    // Atomic: only one of two simultaneous refreshes can retire the old session.
    const claimed = await this.prisma.session.updateMany({
      where: { id: session.id, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    if (claimed.count === 0) throw this.invalidRefresh();
    await this.cache.setJson(revokedSessionKey(session.id), 1, this.accessTtl + 60);

    const next = await this.prisma.session.create({
      data: {
        userId: session.userId,
        tokenHash: sha256Hex(nextRefresh),
        ip: client.ip,
        userAgent: client.userAgent,
        deviceId: session.deviceId,
        expiresAt: new Date(Date.now() + this.refreshTtlMs),
      },
      select: { id: true },
    });
    return {
      userId: session.userId,
      tokens: await this.pair(session.userId, next.id, nextRefresh),
    };
  }

  async verifyAccessToken(token: string): Promise<{ userId: string; sessionId: string }> {
    try {
      const { payload } = await jwtVerify(token, this.key, {
        issuer: ISSUER,
        audience: AUDIENCE,
        algorithms: ['HS256'],
      });
      if (typeof payload.sub !== 'string' || typeof payload.sid !== 'string')
        throw new Error('bad claims');
      return { userId: payload.sub, sessionId: payload.sid };
    } catch (error) {
      if (error instanceof errors.JWTExpired) {
        throw new UnauthorizedException({
          code: 'token_expired',
          message: 'The session has expired.',
        });
      }
      throw new UnauthorizedException({ code: 'unauthorized', message: 'Please sign in.' });
    }
  }

  async revokeSession(sessionId: string): Promise<void> {
    await this.prisma.session.updateMany({
      where: { id: sessionId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    await this.cache.setJson(revokedSessionKey(sessionId), 1, this.accessTtl + 60);
  }

  /** Signs the user out everywhere (optionally keeping one session, for "change password"). */
  async revokeAllSessions(userId: string, keepSessionId?: string): Promise<void> {
    const active = await this.prisma.session.findMany({
      where: { userId, revokedAt: null, ...(keepSessionId ? { id: { not: keepSessionId } } : {}) },
      select: { id: true },
    });
    if (active.length === 0) return;
    const ids = active.map((s) => s.id);
    await this.prisma.session.updateMany({
      where: { id: { in: ids } },
      data: { revokedAt: new Date() },
    });
    await Promise.all(
      ids.map((id) => this.cache.setJson(revokedSessionKey(id), 1, this.accessTtl + 60)),
    );
  }

  isSessionRevoked(sessionId: string): Promise<boolean> {
    return this.cache.exists(revokedSessionKey(sessionId));
  }

  private async pair(userId: string, sessionId: string, refreshToken: string): Promise<TokenPair> {
    const accessToken = await new SignJWT({ sid: sessionId })
      .setProtectedHeader({ alg: 'HS256' })
      .setSubject(userId)
      .setIssuer(ISSUER)
      .setAudience(AUDIENCE)
      .setIssuedAt()
      .setExpirationTime(`${this.accessTtl}s`)
      .sign(this.key);
    return { accessToken, refreshToken, expiresIn: this.accessTtl, tokenType: 'Bearer' };
  }

  private async enforceSessionCap(userId: string): Promise<void> {
    const surplus = await this.prisma.session.findMany({
      where: { userId, revokedAt: null },
      orderBy: { id: 'desc' },
      skip: MAX_ACTIVE_SESSIONS,
      select: { id: true },
    });
    if (surplus.length === 0) return;
    const ids = surplus.map((s) => s.id);
    await this.prisma.session.updateMany({
      where: { id: { in: ids } },
      data: { revokedAt: new Date() },
    });
    await Promise.all(
      ids.map((id) => this.cache.setJson(revokedSessionKey(id), 1, this.accessTtl + 60)),
    );
  }

  private invalidRefresh(): UnauthorizedException {
    return new UnauthorizedException({
      code: 'invalid_refresh_token',
      message: 'Please sign in again.',
    });
  }
}
