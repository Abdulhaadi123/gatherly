import { createSecretKey, type KeyObject } from 'node:crypto';
import { Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { SignJWT, errors, jwtVerify } from 'jose';
import type { ClientInfo } from '../../common/http/client-info.decorator.js';
import { randomToken, sha256Hex } from '../../common/crypto/tokens.js';
import type { Env } from '../../config/env.schema.js';
import { CacheService } from '../../infrastructure/cache/cache.service.js';
import type { Session } from '../../generated/prisma/client.js';
import { PrismaService } from '../../infrastructure/prisma/prisma.service.js';
import type { TokenPair } from './auth.schemas.js';

const ISSUER = 'gatherly-api';
const AUDIENCE = 'gatherly-app';
/** A used refresh token seen again this soon is a repeat of the same request, not a thief's. */
const REFRESH_REUSE_GRACE_MS = 10_000;
/** How long a phone that never got the answer to a refresh may ask again with the token it still has. */
const LOST_ANSWER_MS = 86_400_000;
/** More sessions than this and the oldest are signed out (bounded storage, bounded revocation work). */
const MAX_ACTIVE_SESSIONS = 20;
const USED_TOKEN_KEPT_MS = 7 * 86_400_000;

export const revokedSessionKey = (sessionId: string) => `revoked:sid:${sessionId}`;

interface AuthorizedRequest {
  headers?: Record<string, string | undefined>;
}
interface TokenOwner {
  userId: string;
  sessionId: string;
}

@Injectable()
export class TokenService {
  /** As a key, not as bytes, which would be made into a key again for every request. */
  private readonly key: KeyObject;
  private readonly owners = new WeakMap<AuthorizedRequest, Promise<TokenOwner>>();
  private readonly accessTtl: number;
  private readonly refreshTtlMs: number;

  constructor(
    config: ConfigService<Env, true>,
    private readonly prisma: PrismaService,
    private readonly cache: CacheService,
  ) {
    this.key = createSecretKey(config.get('JWT_ACCESS_SECRET', { infer: true }), 'utf8');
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
   *
   * A used token normally means a stolen copy, and signs that person out everywhere. The exception is a
   * phone that never got the answer (no signal, or the app was closed at that moment): it still holds
   * the old token while the new one was never used. It gets another pair and the unread one is retired,
   * so there is always one working token, and whoever holds the other is found out on its next use.
   */
  async rotate(
    refreshToken: string,
    client: ClientInfo,
  ): Promise<{ userId: string; tokens: TokenPair }> {
    const tokenHash = sha256Hex(refreshToken);
    // Twice, because the same request can arrive twice at once: the slower one then finds the token used.
    for (let attempt = 0; attempt < 2; attempt++) {
      const session = await this.prisma.session.findUnique({ where: { tokenHash } });
      if (!session || session.expiresAt.getTime() <= Date.now()) throw this.invalidRefresh();

      const retiringId = session.revokedAt ? await this.unread(session) : session.id;
      if (!retiringId) {
        if (Date.now() - session.revokedAt!.getTime() > REFRESH_REUSE_GRACE_MS)
          await this.revokeAllSessions(session.userId);
        throw this.invalidRefresh();
      }
      const next = await this.replace(session, retiringId, client);
      if (next) {
        await this.cache.setJson(revokedSessionKey(retiringId), 1, this.accessTtl + 60);
        return {
          userId: session.userId,
          tokens: await this.pair(session.userId, next.id, next.refreshToken),
        };
      }
    }
    throw this.invalidRefresh();
  }

  /** The session given out for this used token, if nobody has refreshed or ended it since. */
  private async unread(used: Session): Promise<string | null> {
    if (!used.replacedById || Date.now() - used.revokedAt!.getTime() > LOST_ANSWER_MS) return null;
    const next = await this.prisma.session.findUnique({
      where: { id: used.replacedById },
      select: { id: true, revokedAt: true },
    });
    return next && !next.revokedAt ? next.id : null;
  }

  /** Retires one session and opens the next, or does nothing when another request got there first. */
  private replace(presented: Session, retiringId: string, client: ClientInfo) {
    const refreshToken = randomToken();
    return this.prisma.$transaction(async (tx) => {
      const claimed = await tx.session.updateMany({
        where: { id: retiringId, revokedAt: null },
        data: {
          revokedAt: new Date(),
          // Kept only as long as it can still give a stolen copy away; then the sweep removes it.
          expiresAt: new Date(
            Math.min(presented.expiresAt.getTime(), Date.now() + USED_TOKEN_KEPT_MS),
          ),
        },
      });
      if (claimed.count === 0) return null;
      const next = await tx.session.create({
        data: {
          userId: presented.userId,
          tokenHash: sha256Hex(refreshToken),
          ip: client.ip,
          userAgent: client.userAgent,
          deviceId: presented.deviceId,
          expiresAt: new Date(Date.now() + this.refreshTtlMs),
        },
        select: { id: true },
      });
      // Only the token that was shown: the unread one gets no successor, so using it gives a thief away.
      await tx.session.update({
        where: { id: presented.id },
        data: { replacedById: next.id },
      });
      return { id: next.id, refreshToken };
    });
  }

  /**
   * Who sent this request, or null when it carries no token. The rate limit and the guard both ask,
   * and the signature is checked once.
   */
  ofRequest(request: AuthorizedRequest): Promise<TokenOwner> | null {
    const known = this.owners.get(request);
    if (known) return known;
    const header = request.headers?.authorization;
    if (!header?.startsWith('Bearer ')) return null;
    const owner = this.verifyAccessToken(header.slice(7).trim());
    this.owners.set(request, owner);
    return owner;
  }

  async verifyAccessToken(token: string): Promise<TokenOwner> {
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
    const phone = await this.prisma.session.findUnique({
      where: { id: sessionId },
      select: { userId: true, deviceId: true },
    });
    if (phone?.deviceId)
      await this.prisma.device.deleteMany({
        where: { id: phone.deviceId, userId: phone.userId },
      });
  }

  /** Signs the user out everywhere (optionally keeping one session, for "change password"). */
  async revokeAllSessions(userId: string, keepSessionId?: string): Promise<void> {
    await this.stopPushes(userId, keepSessionId);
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

  /** A phone that is signed out, perhaps a lost one, no longer shows what people write. */
  private async stopPushes(userId: string, keepSessionId?: string): Promise<void> {
    const kept = keepSessionId
      ? await this.prisma.session.findUnique({
          where: { id: keepSessionId },
          select: { deviceId: true },
        })
      : null;
    await this.prisma.device.deleteMany({
      where: { userId, ...(kept?.deviceId ? { id: { not: kept.deviceId } } : {}) },
    });
  }

  isSessionRevoked(sessionId: string): Promise<boolean> {
    return this.cache.exists(revokedSessionKey(sessionId));
  }

  /** Which of these sessions are signed out; for checking every open connection at once. */
  async revokedSessions(sessionIds: string[]): Promise<Set<string>> {
    const found = await this.cache.existing(sessionIds.map(revokedSessionKey));
    return new Set(sessionIds.filter((id) => found.has(revokedSessionKey(id))));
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
