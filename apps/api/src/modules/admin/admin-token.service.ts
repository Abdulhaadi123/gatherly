import { createSecretKey, type KeyObject } from 'node:crypto';
import { Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { SignJWT, errors, jwtVerify } from 'jose';
import type { Env } from '../../config/env.schema.js';

const ISSUER = 'gatherly-api';
const AUDIENCE = 'gatherly-admin';

/** Admin tokens: different secret and audience from app tokens, so one can never stand in for the other. */
@Injectable()
export class AdminTokenService {
  private readonly key: KeyObject;
  private readonly ttl: number;

  constructor(config: ConfigService<Env, true>) {
    this.key = createSecretKey(config.get('JWT_ADMIN_SECRET', { infer: true }), 'utf8');
    this.ttl = config.get('ADMIN_TOKEN_TTL_SECONDS', { infer: true });
  }

  get expiresIn(): number {
    return this.ttl;
  }

  /** `twoFactor` is false for the short-lived token that may only finish two-factor setup. */
  async sign(adminId: string, twoFactor: boolean): Promise<string> {
    return new SignJWT({ tfa: twoFactor })
      .setProtectedHeader({ alg: 'HS256' })
      .setSubject(adminId)
      .setIssuer(ISSUER)
      .setAudience(AUDIENCE)
      .setIssuedAt()
      .setExpirationTime(twoFactor ? `${this.ttl}s` : '15m')
      .sign(this.key);
  }

  async verify(token: string): Promise<{ adminId: string; twoFactor: boolean }> {
    try {
      const { payload } = await jwtVerify(token, this.key, {
        issuer: ISSUER,
        audience: AUDIENCE,
        algorithms: ['HS256'],
      });
      if (typeof payload.sub !== 'string') throw new Error('bad claims');
      return { adminId: payload.sub, twoFactor: payload.tfa === true };
    } catch (error) {
      if (error instanceof errors.JWTExpired) {
        throw new UnauthorizedException({
          code: 'token_expired',
          message: 'Please sign in again.',
        });
      }
      throw new UnauthorizedException({ code: 'unauthorized', message: 'Please sign in.' });
    }
  }
}
