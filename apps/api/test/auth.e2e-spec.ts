import { SignJWT } from 'jose';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { uuidAt } from '../src/common/utils/uuid-time.js';
import { MaintenanceService } from '../src/modules/maintenance/maintenance.service.js';
import { PASSWORD, activate, activeUser, lastCode, signUp } from './support/helpers.js';
import { type TestContext, createTestContext } from './support/test-app.js';

let ctx: TestContext;

beforeAll(async () => {
  ctx = await createTestContext();
});
afterAll(async () => {
  await ctx.close();
});

const post = (path: string) => ctx.http().post(`/v1${path}`);

describe('registration', () => {
  it('creates a pending account, default settings, a hashed password and sends a code', async () => {
    const res = await post('/auth/email/register')
      .send({
        email: '  New.User@Example.COM ',
        password: PASSWORD,
        displayName: '  Ayesha   Khan ',
        acceptTerms: true,
      })
      .expect(201);

    expect(res.body.user).toMatchObject({
      email: 'new.user@example.com', // normalised
      displayName: 'Ayesha Khan',
      status: 'PENDING_APPROVAL',
      emailVerified: false,
      onboardingCompleted: false,
      language: 'en',
    });
    expect(res.body.tokens).toMatchObject({ tokenType: 'Bearer', expiresIn: 900 });
    expect(JSON.stringify(res.body)).not.toMatch(/passwordHash|argon2/);

    const identity = await ctx.prisma.authIdentity.findFirstOrThrow({
      where: { userId: res.body.user.id },
    });
    expect(identity.passwordHash).toMatch(/^\$argon2id\$/);
    expect(identity.passwordHash).not.toContain(PASSWORD);
    expect(await ctx.prisma.userSettings.count({ where: { userId: res.body.user.id } })).toBe(1);
    const stored = await ctx.prisma.user.findUniqueOrThrow({
      where: { id: res.body.user.id },
      select: { termsAcceptedAt: true },
    });
    expect(stored.termsAcceptedAt).toBeInstanceOf(Date); // consent is recorded
    expect(lastCode(ctx, 'new.user@example.com')).toMatch(/^\d{6}$/);
  });

  it('refuses a second account with the same email, in any letter case', async () => {
    await signUp(ctx, { email: 'dupe@example.com' });
    const res = await post('/auth/email/register')
      .send({
        email: 'DUPE@example.com',
        password: PASSWORD,
        displayName: 'Other',
        acceptTerms: true,
      })
      .expect(409);
    expect(res.body.error.code).toBe('email_taken');
  });

  it('rejects weak passwords with a clear code', async () => {
    const res = await post('/auth/email/register')
      .send({
        email: 'weak@example.com',
        password: 'password123',
        displayName: 'Weak',
        acceptTerms: true,
      })
      .expect(400);
    expect(res.body.error.code).toBe('weak_password');
  });

  it('returns field-level validation errors in the standard envelope', async () => {
    const res = await post('/auth/email/register')
      .send({ email: 'not-an-email', password: 'short', displayName: 'A' })
      .expect(400);
    expect(res.body.error.code).toBe('validation_failed');
    const paths = res.body.error.details.map((d: { path: string }) => d.path);
    expect(paths).toEqual(expect.arrayContaining(['email', 'password', 'displayName']));
    expect(res.body.error.requestId).toBeTruthy();
  });

  it('refuses to create an account unless the terms were accepted', async () => {
    for (const acceptTerms of [undefined, false]) {
      const res = await post('/auth/email/register')
        .send({
          email: 'noterms@example.com',
          password: PASSWORD,
          displayName: 'No Terms',
          acceptTerms,
        })
        .expect(400);
      expect(res.body.error.code).toBe('validation_failed');
      expect(res.body.error.details.map((d: { path: string }) => d.path)).toContain('acceptTerms');
    }
    expect(await ctx.prisma.user.count({ where: { email: 'noterms@example.com' } })).toBe(0);
  });

  it('never echoes unexpected fields into the database (status cannot be chosen by the client)', async () => {
    const res = await post('/auth/email/register')
      .send({
        email: 'sneaky@example.com',
        password: PASSWORD,
        displayName: 'Sneaky',
        acceptTerms: true,
        status: 'ACTIVE',
        tier: 9,
      })
      .expect(201);
    expect(res.body.user.status).toBe('PENDING_APPROVAL');
    const user = await ctx.prisma.user.findUniqueOrThrow({ where: { id: res.body.user.id } });
    expect(user.tier).toBe(1);
  });
});

describe('sign in', () => {
  it('signs in with the right password and records activity', async () => {
    const user = await signUp(ctx);
    const res = await post('/auth/email/login')
      .send({ email: user.email.toUpperCase(), password: user.password })
      .expect(200);
    expect(res.body.user.id).toBe(user.id);
    expect(
      (await ctx.prisma.user.findUniqueOrThrow({ where: { id: user.id } })).lastActiveAt,
    ).not.toBeNull();
  });

  it('answers a wrong password and an unknown email identically', async () => {
    const user = await signUp(ctx);
    const wrong = await post('/auth/email/login')
      .send({ email: user.email, password: 'wrong-password-1' })
      .expect(401);
    const unknown = await post('/auth/email/login')
      .send({ email: 'nobody@example.com', password: 'wrong-password-1' })
      .expect(401);
    expect(wrong.body.error.code).toBe('invalid_credentials');
    expect(unknown.body.error).toEqual({
      ...wrong.body.error,
      requestId: unknown.body.error.requestId,
    });
  });

  it('locks out repeated failures from the same place, even for the right password', async () => {
    const user = await signUp(ctx);
    const here = () => ctx.http('203.0.113.7').post('/v1/auth/email/login');
    for (let i = 0; i < 5; i += 1) {
      await here().send({ email: user.email, password: 'wrong-password-1' }).expect(401);
    }
    const locked = await here().send({ email: user.email, password: user.password }).expect(429);
    expect(locked.body.error.code).toBe('too_many_attempts');
    // Someone elsewhere (the real owner) is not locked out by a stranger's guesses.
    await post('/auth/email/login')
      .send({ email: user.email, password: user.password })
      .expect(200);
    // ...and the lock expires.
    ctx.redis.advance(901_000);
    await here().send({ email: user.email, password: user.password }).expect(200);
  });

  it('a successful sign-in clears the failure counter', async () => {
    const user = await signUp(ctx);
    const here = () => ctx.http('203.0.113.8').post('/v1/auth/email/login');
    for (let i = 0; i < 4; i += 1) {
      await here().send({ email: user.email, password: 'wrong-password-1' }).expect(401);
    }
    await here().send({ email: user.email, password: user.password }).expect(200);
    for (let i = 0; i < 4; i += 1) {
      await here().send({ email: user.email, password: 'wrong-password-1' }).expect(401);
    }
  });

  it('blocks banned and suspended accounts, and lets a deactivated one come back', async () => {
    const banned = await signUp(ctx);
    await ctx.prisma.user.update({ where: { id: banned.id }, data: { status: 'BANNED' } });
    expect(
      (
        await post('/auth/email/login')
          .send({ email: banned.email, password: banned.password })
          .expect(403)
      ).body.error.code,
    ).toBe('account_banned');

    const suspended = await signUp(ctx);
    await ctx.prisma.user.update({ where: { id: suspended.id }, data: { status: 'SUSPENDED' } });
    expect(
      (
        await post('/auth/email/login')
          .send({ email: suspended.email, password: suspended.password })
          .expect(403)
      ).body.error.code,
    ).toBe('account_suspended');

    const paused = await signUp(ctx);
    await ctx.prisma.user.update({
      where: { id: paused.id },
      data: { status: 'DEACTIVATED', approvedAt: new Date() },
    });
    const back = await post('/auth/email/login')
      .send({ email: paused.email, password: paused.password })
      .expect(200);
    expect(back.body.user.status).toBe('ACTIVE');
  });

  it('treats a deleted account as if it never existed', async () => {
    const gone = await signUp(ctx);
    await ctx.prisma.user.update({ where: { id: gone.id }, data: { status: 'DELETED' } });
    const res = await post('/auth/email/login')
      .send({ email: gone.email, password: gone.password })
      .expect(401);
    expect(res.body.error.code).toBe('invalid_credentials');
  });
});

describe('access tokens', () => {
  it('rejects requests without, with a malformed, or with a forged token', async () => {
    await ctx.http().get('/v1/auth/methods').expect(401);
    await ctx.http().get('/v1/auth/methods').set('Authorization', 'Bearer nonsense').expect(401);

    const forged = await new SignJWT({ sid: 'x' })
      .setProtectedHeader({ alg: 'HS256' })
      .setSubject('00000000-0000-7000-8000-000000000000')
      .setIssuer('gatherly-api')
      .setAudience('gatherly-app')
      .setExpirationTime('5m')
      .sign(new TextEncoder().encode('attacker-guessed-secret-0123456789abcdef'));
    await ctx.http().get('/v1/auth/methods').set('Authorization', `Bearer ${forged}`).expect(401);
  });

  it('tells the app when a token has simply expired, so it can refresh', async () => {
    const user = await signUp(ctx);
    const expired = await new SignJWT({ sid: 'x' })
      .setProtectedHeader({ alg: 'HS256' })
      .setSubject(user.id)
      .setIssuer('gatherly-api')
      .setAudience('gatherly-app')
      .setIssuedAt(Math.floor(Date.now() / 1000) - 3600)
      .setExpirationTime(Math.floor(Date.now() / 1000) - 60)
      .sign(new TextEncoder().encode(process.env.JWT_ACCESS_SECRET!));
    const res = await ctx
      .http()
      .get('/v1/auth/methods')
      .set('Authorization', `Bearer ${expired}`)
      .expect(401);
    expect(res.body.error.code).toBe('token_expired');
  });

  it('refuses an admin-audience token on app routes', async () => {
    const user = await signUp(ctx);
    const adminToken = await new SignJWT({ sid: 'x' })
      .setProtectedHeader({ alg: 'HS256' })
      .setSubject(user.id)
      .setIssuer('gatherly-api')
      .setAudience('gatherly-admin')
      .setExpirationTime('5m')
      .sign(new TextEncoder().encode(process.env.JWT_ACCESS_SECRET!));
    await ctx
      .http()
      .get('/v1/auth/methods')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(401);
  });

  it('applies a ban to a token that is still valid, immediately', async () => {
    const user = await signUp(ctx);
    await ctx.http().get('/v1/auth/methods').set(user.auth).expect(200);
    await ctx.prisma.user.update({ where: { id: user.id }, data: { status: 'BANNED' } });
    ctx.redis.flush(); // what the admin action does through UserStateService.invalidate
    const res = await ctx.http().get('/v1/auth/methods').set(user.auth).expect(403);
    expect(res.body.error.code).toBe('account_banned');
  });
});

describe('refresh tokens', () => {
  it('rotates: a new pair works and the old refresh token stops working', async () => {
    const user = await signUp(ctx);
    const next = await post('/auth/refresh').send({ refreshToken: user.refreshToken }).expect(200);
    expect(next.body.refreshToken).not.toBe(user.refreshToken);
    await ctx
      .http()
      .get('/v1/auth/methods')
      .set('Authorization', `Bearer ${next.body.accessToken}`)
      .expect(200);

    await post('/auth/refresh').send({ refreshToken: next.body.refreshToken }).expect(200);
    // The first one again, straight away: refused, but not taken for theft.
    await post('/auth/refresh').send({ refreshToken: user.refreshToken }).expect(401);
    expect(await ctx.prisma.session.count({ where: { userId: user.id, revokedAt: null } })).toBe(1);
  });

  /** As if the last refresh of this person had happened a while ago. */
  const later = (userId: string, ms: number) =>
    ctx.prisma.session.updateMany({
      where: { userId, revokedAt: { not: null } },
      data: { revokedAt: new Date(Date.now() - ms) },
    });

  it('lets a phone that never got the answer ask again, even an hour later', async () => {
    const user = await signUp(ctx);
    const lost = await post('/auth/refresh').send({ refreshToken: user.refreshToken }).expect(200);
    await later(user.id, 3_600_000);

    const again = await post('/auth/refresh').send({ refreshToken: user.refreshToken }).expect(200);
    await ctx
      .http()
      .get('/v1/auth/methods')
      .set('Authorization', `Bearer ${again.body.accessToken}`)
      .expect(200);
    // Whoever holds the unread answer is not the owner: its access ends, and using it ends everything.
    await ctx
      .http()
      .get('/v1/auth/methods')
      .set('Authorization', `Bearer ${lost.body.accessToken}`)
      .expect(401);
    await later(user.id, 60_000);
    await post('/auth/refresh').send({ refreshToken: lost.body.refreshToken }).expect(401);
    await post('/auth/refresh').send({ refreshToken: again.body.refreshToken }).expect(401);
  });

  it('does not wait for a lost answer for ever', async () => {
    const user = await signUp(ctx);
    await post('/auth/refresh').send({ refreshToken: user.refreshToken }).expect(200);
    await later(user.id, 2 * 86_400_000);
    await post('/auth/refresh').send({ refreshToken: user.refreshToken }).expect(401);
  });

  it('treats reuse of an old token after the grace window as theft and signs everything out', async () => {
    const user = await signUp(ctx);
    const second = await post('/auth/refresh')
      .send({ refreshToken: user.refreshToken })
      .expect(200);
    const next = await post('/auth/refresh')
      .send({ refreshToken: second.body.refreshToken })
      .expect(200);
    await later(user.id, 60_000);

    await post('/auth/refresh').send({ refreshToken: user.refreshToken }).expect(401);
    // The thief's replay also killed the real owner's newest token and access token.
    await post('/auth/refresh').send({ refreshToken: next.body.refreshToken }).expect(401);
    const res = await ctx
      .http()
      .get('/v1/auth/methods')
      .set('Authorization', `Bearer ${next.body.accessToken}`)
      .expect(401);
    expect(res.body.error.code).toBe('session_revoked');
  });

  it('leaves one working session when the same refresh arrives twice at once', async () => {
    const user = await signUp(ctx);
    const results = await Promise.all([
      post('/auth/refresh').send({ refreshToken: user.refreshToken }),
      post('/auth/refresh').send({ refreshToken: user.refreshToken }),
    ]);
    expect(results.map((r) => r.status)).toEqual([200, 200]);
    expect(await ctx.prisma.session.count({ where: { userId: user.id, revokedAt: null } })).toBe(1);
  });

  it('rejects an unknown token', async () => {
    const res = await post('/auth/refresh')
      .send({ refreshToken: 'x'.repeat(43) })
      .expect(401);
    expect(res.body.error.code).toBe('invalid_refresh_token');
  });

  it('keeps at most 20 live sessions per user', async () => {
    const user = await signUp(ctx);
    for (let i = 0; i < 22; i += 1) {
      await post('/auth/email/login')
        .send({ email: user.email, password: user.password })
        .expect(200);
    }
    const live = await ctx.prisma.session.count({ where: { userId: user.id, revokedAt: null } });
    expect(live).toBe(20);
  });
});

describe('logout', () => {
  it('signs out this device only', async () => {
    const user = await signUp(ctx);
    const other = await post('/auth/email/login')
      .send({ email: user.email, password: user.password })
      .expect(200);

    await post('/auth/logout').set(user.auth).expect(204);
    expect(
      (await ctx.http().get('/v1/auth/methods').set(user.auth).expect(401)).body.error.code,
    ).toBe('session_revoked');
    await post('/auth/refresh').send({ refreshToken: user.refreshToken }).expect(401);
    await ctx
      .http()
      .get('/v1/auth/methods')
      .set('Authorization', `Bearer ${other.body.tokens.accessToken}`)
      .expect(200);
  });

  it('signs out every device', async () => {
    const user = await signUp(ctx);
    const other = await post('/auth/email/login')
      .send({ email: user.email, password: user.password })
      .expect(200);
    await post('/auth/logout-all').set(user.auth).expect(204);
    await ctx
      .http()
      .get('/v1/auth/methods')
      .set('Authorization', `Bearer ${other.body.tokens.accessToken}`)
      .expect(401);
  });
});

describe('phones that are signed out', () => {
  it('stop getting what is sent to the person', async () => {
    const user = await activeUser(ctx);
    const signIn = async () => {
      const { body } = await post('/auth/email/login')
        .send({ email: user.email, password: user.password })
        .expect(200);
      return { Authorization: `Bearer ${body.tokens.accessToken}` };
    };
    const register = (auth: Record<string, string>, name: string) =>
      post('/devices')
        .set(auth)
        .send({ platform: 'android', pushToken: `ExponentPushToken[${user.id}-${name}]` })
        .expect(200);
    const phones = async () =>
      (await ctx.prisma.device.findMany({ where: { userId: user.id } })).map((d) =>
        d.pushToken.slice(user.id.length + 19, -1),
      );
    const [lost, old] = [await signIn(), await signIn()];
    await register(user.auth, 'mine');
    await register(lost, 'lost');
    await register(old, 'old');

    await post('/auth/logout').set(old).expect(204);
    expect((await phones()).toSorted()).toEqual(['lost', 'mine']);
    await post('/auth/password/change')
      .set(user.auth)
      .send({ currentPassword: user.password, newPassword: 'another long password 7' })
      .expect(200);
    expect(await phones()).toEqual(['mine']);
    await post('/auth/logout-all').set(user.auth).expect(204);
    expect(await phones()).toEqual([]);
  });
});

describe('email verification', () => {
  it('confirms the right code once, and counts wrong guesses', async () => {
    const user = await signUp(ctx);
    const wrong = await post('/auth/email/verify')
      .set(user.auth)
      .send({ code: '000000' })
      .expect(400);
    expect(wrong.body.error.code).toBe('invalid_code');

    await post('/auth/email/verify')
      .set(user.auth)
      .send({ code: lastCode(ctx, user.email) })
      .expect(200);
    expect(
      (await ctx.prisma.user.findUniqueOrThrow({ where: { id: user.id } })).emailVerifiedAt,
    ).not.toBeNull();
    // Single use.
    await post('/auth/email/verify')
      .set(user.auth)
      .send({ code: lastCode(ctx, user.email) })
      .expect(400);
  });

  it('kills a code after five wrong guesses, even if the right one comes next', async () => {
    const user = await signUp(ctx);
    const right = lastCode(ctx, user.email);
    const wrong = right === '123456' ? '654321' : '123456';
    for (let i = 0; i < 5; i += 1) {
      await post('/auth/email/verify').set(user.auth).send({ code: wrong }).expect(400);
    }
    await post('/auth/email/verify').set(user.auth).send({ code: right }).expect(400);
  });

  it('ignores an expired code', async () => {
    const user = await signUp(ctx);
    await ctx.prisma.emailCode.updateMany({
      where: { userId: user.id },
      data: { expiresAt: new Date(Date.now() - 1000) },
    });
    await post('/auth/email/verify')
      .set(user.auth)
      .send({ code: lastCode(ctx, user.email) })
      .expect(400);
  });

  it('a new code cancels the old one, with a cooldown between requests', async () => {
    const user = await signUp(ctx);
    const first = lastCode(ctx, user.email);
    await post('/auth/email/resend').set(user.auth).expect(200);
    expect((await post('/auth/email/resend').set(user.auth).expect(429)).body.error.code).toBe(
      'resend_too_soon',
    );

    ctx.redis.advance(61_000);
    await post('/auth/email/resend').set(user.auth).expect(200);
    const latest = lastCode(ctx, user.email);
    if (latest !== first)
      await post('/auth/email/verify').set(user.auth).send({ code: first }).expect(400);
    await post('/auth/email/verify').set(user.auth).send({ code: latest }).expect(200);
    expect((await post('/auth/email/resend').set(user.auth).expect(409)).body.error.code).toBe(
      'already_verified',
    );
  });

  it('does not store the code in clear text', async () => {
    const user = await signUp(ctx);
    const code = lastCode(ctx, user.email);
    const row = await ctx.prisma.emailCode.findFirstOrThrow({ where: { userId: user.id } });
    expect(row.codeHash).not.toContain(code);
    expect(row.codeHash).toHaveLength(64);
  });
});

describe('password reset', () => {
  it('answers the same for known and unknown emails (no account discovery)', async () => {
    const user = await signUp(ctx);
    const known = await post('/auth/password/forgot').send({ email: user.email }).expect(202);
    const unknown = await post('/auth/password/forgot')
      .send({ email: 'ghost@example.com' })
      .expect(202);
    expect(known.body).toEqual(unknown.body);
    expect(ctx.mailer.sent.some((m) => m.to === 'ghost@example.com')).toBe(false);
  });

  it('sets a new password with the code, signs out every device, and the old password stops working', async () => {
    const user = await signUp(ctx);
    await post('/auth/password/forgot').send({ email: user.email }).expect(202);
    const code = lastCode(ctx, user.email);

    await post('/auth/password/reset')
      .send({ email: user.email, code: '000000', newPassword: 'fresh-Pass-7733' })
      .expect(400);
    await post('/auth/password/reset')
      .send({ email: user.email, code, newPassword: 'fresh-Pass-7733' })
      .expect(200);

    await ctx.http().get('/v1/auth/methods').set(user.auth).expect(401);
    await post('/auth/email/login')
      .send({ email: user.email, password: user.password })
      .expect(401);
    await post('/auth/email/login')
      .send({ email: user.email, password: 'fresh-Pass-7733' })
      .expect(200);
    // The code cannot be reused.
    await post('/auth/password/reset')
      .send({ email: user.email, code, newPassword: 'another-Pass-1122' })
      .expect(400);
  });

  it('refuses a weak new password without burning the code', async () => {
    const user = await signUp(ctx);
    await post('/auth/password/forgot').send({ email: user.email }).expect(202);
    const code = lastCode(ctx, user.email);
    await post('/auth/password/reset')
      .send({ email: user.email, code, newPassword: 'password123' })
      .expect(400);
    await post('/auth/password/reset')
      .send({ email: user.email, code, newPassword: 'fresh-Pass-7733' })
      .expect(200);
  });
});

describe('change password', () => {
  it('needs the current password, then signs out the OTHER devices only', async () => {
    const user = await signUp(ctx);
    const other = await post('/auth/email/login')
      .send({ email: user.email, password: user.password })
      .expect(200);

    await post('/auth/password/change')
      .set(user.auth)
      .send({ currentPassword: 'wrong-password-1', newPassword: 'fresh-Pass-7733' })
      .expect(401);
    await post('/auth/password/change')
      .set(user.auth)
      .send({ currentPassword: user.password, newPassword: 'fresh-Pass-7733' })
      .expect(200);

    await ctx.http().get('/v1/auth/methods').set(user.auth).expect(200);
    await ctx
      .http()
      .get('/v1/auth/methods')
      .set('Authorization', `Bearer ${other.body.tokens.accessToken}`)
      .expect(401);
    await post('/auth/email/login')
      .send({ email: user.email, password: 'fresh-Pass-7733' })
      .expect(200);
  });
});

describe('login methods', () => {
  it('lists how the account can sign in', async () => {
    const user = await signUp(ctx);
    const res = await ctx.http().get('/v1/auth/methods').set(user.auth).expect(200);
    expect(res.body.methods).toEqual([{ provider: 'EMAIL', createdAt: expect.any(String) }]);
  });
});

describe('email codes', () => {
  it('allow five guesses, even when they are all sent at once', async () => {
    const user = await signUp(ctx);
    const right = lastCode(ctx, user.email);
    const wrong = right === '000000' ? '111111' : '000000';
    const guesses = await Promise.all(
      Array.from({ length: 8 }, () =>
        ctx.http().post('/v1/auth/email/verify').set(user.auth).send({ code: wrong }),
      ),
    );
    expect(guesses.every((g) => g.status === 400)).toBe(true);
    const { attempts } = await ctx.prisma.emailCode.findFirstOrThrow({
      where: { userId: user.id },
      select: { attempts: true },
    });
    expect(attempts).toBe(5);
    await ctx.http().post('/v1/auth/email/verify').set(user.auth).send({ code: right }).expect(400);
  });
});

describe('housekeeping', () => {
  it('throws away sessions, codes and notifications nobody can use any more', async () => {
    const user = await signUp(ctx);
    const old = new Date(Date.now() - 100 * 86_400_000);
    await ctx.prisma.session.create({
      data: { userId: user.id, tokenHash: 'long-gone', expiresAt: old },
    });
    await ctx.prisma.notification.createMany({
      data: [
        { id: uuidAt(old), userId: user.id, type: 'old_news', createdAt: old },
        { userId: user.id, type: 'fresh_news' },
      ],
    });
    const swept = await ctx.app.get(MaintenanceService).sweep();
    expect(swept.sessions).toBeGreaterThanOrEqual(1);
    expect(await ctx.prisma.session.count({ where: { tokenHash: 'long-gone' } })).toBe(0);
    expect(
      (await ctx.prisma.notification.findMany({ where: { userId: user.id } })).map((n) => n.type),
    ).toEqual(['fresh_news']);
    // The session in use is untouched.
    await ctx.http().get('/v1/me').set(user.auth).expect(200);
  });
});

describe('approval gate helper', () => {
  it('activate() makes a user ACTIVE for later feature tests', async () => {
    const user = await signUp(ctx);
    await activate(ctx, user);
    expect((await ctx.prisma.user.findUniqueOrThrow({ where: { id: user.id } })).status).toBe(
      'ACTIVE',
    );
  });
});
