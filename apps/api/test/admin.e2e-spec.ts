import { randomUUID } from 'node:crypto';
import { hash } from '@node-rs/argon2';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { totpCode } from '../src/common/crypto/totp.js';
import type { AdminRole } from '../src/generated/prisma/enums.js';
import { type TestUser, activeUser, completeOnboarding, signUp } from './support/helpers.js';
import { type TestContext, createTestContext } from './support/test-app.js';

let ctx: TestContext;
beforeAll(async () => {
  ctx = await createTestContext();
});
afterAll(async () => {
  await ctx.close();
});

const ADMIN_PASSWORD = 'admin-Passphrase-2026';

interface TestAdmin {
  id: string;
  email: string;
  token: string;
  auth: { Authorization: string };
  secret: string;
}

/** An admin with two-factor already set up, signed in. `role` picks what they may do. */
async function adminWith(role: AdminRole): Promise<TestAdmin> {
  const email = `admin-${randomUUID().slice(0, 8)}@example.com`;
  const row = await ctx.prisma.adminUser.create({
    data: {
      email,
      displayName: `Admin ${role}`,
      role,
      passwordHash: await hash(ADMIN_PASSWORD, { memoryCost: 1024, timeCost: 1, parallelism: 1 }),
    },
  });

  const first = (
    await ctx
      .http()
      .post('/v1/admin/auth/login')
      .send({ email, password: ADMIN_PASSWORD })
      .expect(200)
  ).body;
  const setup = (
    await ctx
      .http()
      .post('/v1/admin/auth/2fa/setup')
      .set('Authorization', `Bearer ${first.token}`)
      .expect(200)
  ).body;
  const done = (
    await ctx
      .http()
      .post('/v1/admin/auth/2fa/confirm')
      .set('Authorization', `Bearer ${first.token}`)
      .send({ code: totpCode(setup.secret, Date.now()) })
      .expect(200)
  ).body;
  return {
    id: row.id,
    email,
    token: done.token,
    auth: { Authorization: `Bearer ${done.token}` },
    secret: setup.secret,
  };
}

const admin = (a: TestAdmin) => ({
  get: (path: string) => ctx.http().get(`/v1/admin${path}`).set(a.auth),
  post: (path: string) => ctx.http().post(`/v1/admin${path}`).set(a.auth),
  patch: (path: string) => ctx.http().patch(`/v1/admin${path}`).set(a.auth),
});

describe('admin sign-in and two-factor', () => {
  it('requires two-factor setup before anything else, then enforces it on every sign-in', async () => {
    const email = `fresh-${randomUUID().slice(0, 8)}@example.com`;
    await ctx.prisma.adminUser.create({
      data: {
        email,
        displayName: 'Fresh',
        role: 'ADMIN',
        passwordHash: await hash(ADMIN_PASSWORD, { memoryCost: 1024, timeCost: 1, parallelism: 1 }),
      },
    });

    const first = (
      await ctx
        .http()
        .post('/v1/admin/auth/login')
        .send({ email, password: ADMIN_PASSWORD })
        .expect(200)
    ).body;
    expect(first.requiresTwoFactorSetup).toBe(true);
    const limited = { Authorization: `Bearer ${first.token}` };

    // The limited token can only finish setup.
    expect((await ctx.http().get('/v1/admin/users').set(limited).expect(403)).body.error.code).toBe(
      'two_factor_required',
    );
    await ctx.http().get('/v1/admin/auth/me').set(limited).expect(200);

    const setup = (await ctx.http().post('/v1/admin/auth/2fa/setup').set(limited).expect(200)).body;
    expect(setup.otpauthUrl).toMatch(/^otpauth:\/\/totp\/.+secret=/);
    expect(
      (
        await ctx
          .http()
          .post('/v1/admin/auth/2fa/confirm')
          .set(limited)
          .send({ code: '000000' })
          .expect(400)
      ).body.error.code,
    ).toBe('invalid_totp');
    const full = (
      await ctx
        .http()
        .post('/v1/admin/auth/2fa/confirm')
        .set(limited)
        .send({ code: totpCode(setup.secret, Date.now()) })
        .expect(200)
    ).body;
    expect(full.requiresTwoFactorSetup).toBe(false);
    await ctx
      .http()
      .get('/v1/admin/users')
      .set({ Authorization: `Bearer ${full.token}` })
      .expect(200);

    // The secret is stored encrypted, never in clear.
    const stored = await ctx.prisma.adminUser.findUniqueOrThrow({ where: { email } });
    expect(stored.totpSecretEncrypted).toMatch(/^v1\./);
    expect(stored.totpSecretEncrypted).not.toContain(setup.secret);

    // Next sign-in needs the code.
    expect(
      (
        await ctx
          .http()
          .post('/v1/admin/auth/login')
          .send({ email, password: ADMIN_PASSWORD })
          .expect(401)
      ).body.error.code,
    ).toBe('totp_required');
    expect(
      (
        await ctx
          .http()
          .post('/v1/admin/auth/login')
          .send({ email, password: ADMIN_PASSWORD, totp: '123456' })
          .expect(401)
      ).body.error.code,
    ).toBe('invalid_totp');
    const code = totpCode(setup.secret, Date.now() + 30_000); // next window: unused so far
    await ctx
      .http()
      .post('/v1/admin/auth/login')
      .send({ email, password: ADMIN_PASSWORD, totp: code })
      .expect(200);
    // The same code cannot be replayed.
    expect(
      (
        await ctx
          .http()
          .post('/v1/admin/auth/login')
          .send({ email, password: ADMIN_PASSWORD, totp: code })
          .expect(401)
      ).body.error.code,
    ).toBe('invalid_totp');

    // Setup cannot be restarted once enabled.
    expect(
      (
        await ctx
          .http()
          .post('/v1/admin/auth/2fa/setup')
          .set({ Authorization: `Bearer ${full.token}` })
          .expect(409)
      ).body.error.code,
    ).toBe('two_factor_enabled');
  });

  it('answers a wrong password, an unknown email and a deactivated account identically', async () => {
    const a = await adminWith('ADMIN');
    const wrong = await ctx
      .http()
      .post('/v1/admin/auth/login')
      .send({ email: a.email, password: 'nope-nope-nope-1' })
      .expect(401);
    const unknown = await ctx
      .http()
      .post('/v1/admin/auth/login')
      .send({ email: 'nobody@example.com', password: 'nope-nope-nope-1' })
      .expect(401);
    await ctx.prisma.adminUser.update({ where: { id: a.id }, data: { isActive: false } });
    const inactive = await ctx
      .http()
      .post('/v1/admin/auth/login')
      .send({ email: a.email, password: ADMIN_PASSWORD })
      .expect(401);
    for (const res of [wrong, unknown, inactive])
      expect(res.body.error.code).toBe('invalid_credentials');
  });

  it('locks out repeated failures from one place', async () => {
    const a = await adminWith('ADMIN');
    const here = () => ctx.http('198.51.100.9').post('/v1/admin/auth/login');
    for (let i = 0; i < 5; i += 1)
      await here().send({ email: a.email, password: 'wrong-password-1' }).expect(401);
    expect(
      (
        await here()
          .send({ email: a.email, password: ADMIN_PASSWORD, totp: totpCode(a.secret, Date.now()) })
          .expect(429)
      ).body.error.code,
    ).toBe('too_many_attempts');
  });

  it('keeps admin and app tokens apart in both directions', async () => {
    const a = await adminWith('SUPER_ADMIN');
    const user = await activeUser(ctx);
    await ctx.http().get('/v1/me').set(a.auth).expect(401); // admin token on an app route
    await ctx.http().get('/v1/admin/users').set(user.auth).expect(401); // app token on an admin route
    await ctx.http().get('/v1/admin/users').expect(401);
  });

  it('stops working the moment an admin is deactivated', async () => {
    const a = await adminWith('ADMIN');
    await admin(a).get('/users').expect(200);
    await ctx.prisma.adminUser.update({ where: { id: a.id }, data: { isActive: false } });
    await admin(a).get('/users').expect(401);
  });
});

describe('roles', () => {
  it('lets each role do only its job', async () => {
    const support = await adminWith('SUPPORT');
    const moderator = await adminWith('MODERATOR');
    const boss = await adminWith('ADMIN');
    const finance = await adminWith('FINANCE');
    const target = await signUp(ctx);

    await admin(support).get('/users').expect(200);
    expect(
      (await admin(support).post(`/users/${target.id}/approve`).expect(403)).body.error.code,
    ).toBe('insufficient_role');
    await admin(support).get('/audit-logs').expect(403);

    await admin(finance).get('/users').expect(403); // finance has no user access in Phase 1
    await admin(moderator).get('/reports').expect(200);
    await admin(moderator).get('/change-requests').expect(403);
    await admin(moderator)
      .post(`/users/${target.id}/ban`)
      .send({ reason: 'testing roles' })
      .expect(403);

    await admin(boss).get('/audit-logs').expect(200);
    await admin(boss).get('/change-requests').expect(200);
  });

  it('SUPER_ADMIN can do everything', async () => {
    const root = await adminWith('SUPER_ADMIN');
    await admin(root).get('/users').expect(200);
    await admin(root).get('/audit-logs').expect(200);
    await admin(root).get('/reports').expect(200);
  });
});

describe('reviewing people', () => {
  it('lists, filters, searches and pages people, with open-report counts', async () => {
    const a = await adminWith('ADMIN');
    const alice = await signUp(ctx, { displayName: 'Zulekha Findme' });
    const bob = await signUp(ctx, { displayName: 'Bob Other' });
    await activeUser(ctx); // an ACTIVE person, excluded by the status filter
    const reporter = await activeUser(ctx);
    await ctx
      .http()
      .post(`/v1/users/${alice.id}/report`)
      .set(reporter.auth)
      .send({ reason: 'spam' })
      .expect(201);

    const pending = (await admin(a).get('/users?status=PENDING_APPROVAL&limit=100').expect(200))
      .body;
    const ids = pending.items.map((u: { id: string }) => u.id);
    expect(ids).toEqual(expect.arrayContaining([alice.id, bob.id]));
    expect(pending.items.every((u: { status: string }) => u.status === 'PENDING_APPROVAL')).toBe(
      true,
    );
    expect(pending.items.find((u: { id: string }) => u.id === alice.id)).toMatchObject({
      openReports: 1,
      emailVerified: false,
      photoCount: 0,
    });

    const found = (await admin(a).get('/users?q=findme').expect(200)).body;
    expect(found.items.map((u: { id: string }) => u.id)).toEqual([alice.id]);
    expect(
      (await admin(a).get(`/users?q=${alice.email.toUpperCase()}`).expect(200)).body.items[0].id,
    ).toBe(alice.id);

    const page1 = (await admin(a).get('/users?limit=2').expect(200)).body;
    expect(page1.items).toHaveLength(2);
    const page2 = (await admin(a).get(`/users?limit=2&cursor=${page1.nextCursor}`).expect(200))
      .body;
    expect(
      page2.items.some((u: { id: string }) =>
        page1.items.some((p: { id: string }) => p.id === u.id),
      ),
    ).toBe(false);
    await admin(a).get('/users?q=a').expect(400); // too short to search
  });

  it('shows everything needed to review one profile', async () => {
    const a = await adminWith('MODERATOR');
    const user = await signUp(ctx, { displayName: 'Review Me' });
    const ticket = (
      await ctx
        .http()
        .post('/v1/me/photos/upload-url')
        .set(user.auth)
        .send({ contentType: 'image/jpeg', sizeBytes: 1000 })
        .expect(201)
    ).body;
    ctx.storage.simulateUpload(ticket.key);
    await ctx.http().post('/v1/me/photos').set(user.auth).send({ key: ticket.key }).expect(201);

    const detail = (await admin(a).get(`/users/${user.id}`).expect(200)).body;
    expect(detail).toMatchObject({
      displayName: 'Review Me',
      email: user.email,
      status: 'PENDING_APPROVAL',
      openReports: 0,
      activeSessions: 1,
    });
    expect(detail.photos).toHaveLength(1);
    expect(detail.photos[0].url).toContain('signature=');
    await admin(a).get('/users/00000000-0000-7000-8000-000000000000').expect(404);
  });

  it('approve: the person gets in at once, photos go live, they are told, and it is audited', async () => {
    const a = await adminWith('ADMIN');
    const user = await signUp(ctx);
    const ticket = (
      await ctx
        .http()
        .post('/v1/me/photos/upload-url')
        .set(user.auth)
        .send({ contentType: 'image/jpeg', sizeBytes: 1000 })
        .expect(201)
    ).body;
    ctx.storage.simulateUpload(ticket.key);
    await ctx.http().post('/v1/me/photos').set(user.auth).send({ key: ticket.key }).expect(201);

    // Before: social features are closed. (This also fills the status cache, which approval must drop.)
    expect(
      (await ctx.http().get('/v1/connections').set(user.auth).expect(403)).body.error.code,
    ).toBe('profile_pending_approval');

    // A profile that was never sent for review cannot be approved, and nothing changes.
    expect((await admin(a).post(`/users/${user.id}/approve`).expect(409)).body.error.code).toBe(
      'onboarding_incomplete',
    );
    expect((await ctx.http().get('/v1/me').set(user.auth).expect(200)).body.status).toBe(
      'PENDING_APPROVAL',
    );
    await completeOnboarding(ctx, user);

    const res = await admin(a).post(`/users/${user.id}/approve`).expect(200);
    expect(res.body).toEqual({ id: user.id, status: 'ACTIVE' });

    await ctx.http().get('/v1/connections').set(user.auth).expect(200); // same token, now allowed
    const me = (await ctx.http().get('/v1/me').set(user.auth).expect(200)).body;
    expect(me.status).toBe('ACTIVE');
    expect(me.photos[0].status).toBe('APPROVED');
    const note = (await ctx.http().get('/v1/notifications').set(user.auth).expect(200)).body
      .items[0];
    expect(note.type).toBe('profile_approved');

    const log = await ctx.prisma.adminAuditLog.findFirstOrThrow({
      where: { action: 'user.approve', entityId: user.id },
    });
    expect(log).toMatchObject({ adminId: a.id, entityType: 'user' });
    expect(log.ip).toBeTruthy();

    expect((await admin(a).post(`/users/${user.id}/approve`).expect(409)).body.error.code).toBe(
      'invalid_state',
    );
  });

  it('request changes: stays pending, the person sees the reason', async () => {
    const a = await adminWith('MODERATOR');
    const user = await signUp(ctx);
    await admin(a).post(`/users/${user.id}/request-changes`).send({ reason: '' }).expect(400);
    await admin(a)
      .post(`/users/${user.id}/request-changes`)
      .send({ reason: 'Please add a clear photo of your face.' })
      .expect(200);

    const me = (await ctx.http().get('/v1/me').set(user.auth).expect(200)).body;
    expect(me).toMatchObject({
      status: 'PENDING_APPROVAL',
      lastApprovalNote: 'Please add a clear photo of your face.',
    });
    const note = (await ctx.http().get('/v1/notifications').set(user.auth).expect(200)).body
      .items[0];
    expect(note).toMatchObject({
      type: 'profile_changes_requested',
      body: 'Please add a clear photo of your face.',
    });

    await completeOnboarding(ctx, user);
    await admin(a).post(`/users/${user.id}/approve`).expect(200);
    expect(
      (await ctx.http().get('/v1/me').set(user.auth).expect(200)).body.lastApprovalNote,
    ).toBeNull();
  });

  it('suspend and ban cut a person off everywhere, immediately; restore brings them back', async () => {
    const a = await adminWith('ADMIN');
    const user = await activeUser(ctx);
    const otherDevice = (
      await ctx
        .http()
        .post('/v1/auth/email/login')
        .send({ email: user.email, password: user.password })
        .expect(200)
    ).body.tokens;
    await ctx.http().get('/v1/me').set(user.auth).expect(200);

    await admin(a)
      .post(`/users/${user.id}/suspend`)
      .send({ reason: 'Harassment reports under review' })
      .expect(200);
    // Every existing session is signed out on the spot (the status check would also stop them with 403).
    expect((await ctx.http().get('/v1/me').set(user.auth).expect(401)).body.error.code).toBe(
      'session_revoked',
    );
    await ctx
      .http()
      .get('/v1/me')
      .set({ Authorization: `Bearer ${otherDevice.accessToken}` })
      .expect(401);
    await ctx
      .http()
      .post('/v1/auth/refresh')
      .send({ refreshToken: otherDevice.refreshToken })
      .expect(401);
    await ctx
      .http()
      .post('/v1/auth/email/login')
      .send({ email: user.email, password: user.password })
      .expect(403);
    expect((await ctx.prisma.user.findUniqueOrThrow({ where: { id: user.id } })).statusReason).toBe(
      'Harassment reports under review',
    );

    await admin(a).post(`/users/${user.id}/restore`).send({}).expect(200);
    const back = (
      await ctx
        .http()
        .post('/v1/auth/email/login')
        .send({ email: user.email, password: user.password })
        .expect(200)
    ).body;
    expect(back.user.status).toBe('ACTIVE');

    await admin(a).post(`/users/${user.id}/ban`).send({ reason: 'Confirmed scam' }).expect(200);
    expect(
      (
        await ctx
          .http()
          .post('/v1/auth/email/login')
          .send({ email: user.email, password: user.password })
          .expect(403)
      ).body.error.code,
    ).toBe('account_banned');
    await admin(a).post(`/users/${user.id}/suspend`).send({ reason: 'x y z' }).expect(409); // banned: cannot be "suspended"
    await admin(a).post(`/users/${user.id}/restore`).send({}).expect(200);
  });

  it('restoring someone who was never approved sends them back to the approval queue', async () => {
    const a = await adminWith('ADMIN');
    const user = await signUp(ctx);
    await admin(a).post(`/users/${user.id}/ban`).send({ reason: 'Fake profile' }).expect(200);
    expect(
      (await admin(a).post(`/users/${user.id}/restore`).send({}).expect(200)).body.status,
    ).toBe('PENDING_APPROVAL');
    await admin(a).post(`/users/${user.id}/restore`).send({}).expect(409); // nothing left to restore
  });

  it('requires a reason to suspend or ban', async () => {
    const a = await adminWith('ADMIN');
    const user = await activeUser(ctx);
    await admin(a).post(`/users/${user.id}/suspend`).send({}).expect(400);
    await admin(a).post(`/users/${user.id}/ban`).send({ reason: 'ab' }).expect(400);
  });
});

describe('name and gender requests', () => {
  async function ask(user: TestUser, body: object) {
    return (await ctx.http().post('/v1/me/change-requests').set(user.auth).send(body).expect(201))
      .body;
  }

  it('shows current and requested values; approving applies the change, tells the person, and is audited', async () => {
    const a = await adminWith('SUPPORT');
    const user = await activeUser(ctx, 'Old Name');
    const request = await ask(user, { field: 'NAME', newValue: 'New Name' });

    const list = (await admin(a).get('/change-requests').expect(200)).body;
    expect(list.items.find((r: { id: string }) => r.id === request.id)).toMatchObject({
      field: 'NAME',
      currentValue: 'Old Name',
      newValue: 'New Name',
      user: { id: user.id },
    });

    await admin(a)
      .patch(`/change-requests/${request.id}`)
      .send({ decision: 'approve' })
      .expect(200);
    expect((await ctx.http().get('/v1/me').set(user.auth).expect(200)).body.displayName).toBe(
      'New Name',
    );
    expect(
      (await ctx.http().get('/v1/notifications').set(user.auth).expect(200)).body.items[0].type,
    ).toBe('change_request_approved');
    expect(
      await ctx.prisma.adminAuditLog.count({
        where: { action: 'change_request.approve', entityId: request.id },
      }),
    ).toBe(1);

    expect(
      (
        await admin(a)
          .patch(`/change-requests/${request.id}`)
          .send({ decision: 'reject' })
          .expect(409)
      ).body.error.code,
    ).toBe('already_decided');
    expect(
      (await admin(a).get('/change-requests').expect(200)).body.items.some(
        (r: { id: string }) => r.id === request.id,
      ),
    ).toBe(false);
  });

  it('rejecting leaves the name alone and records the reason', async () => {
    const a = await adminWith('ADMIN');
    const user = await activeUser(ctx, 'Stay Same');
    const request = await ask(user, { field: 'NAME', newValue: 'Different Name' });
    await admin(a)
      .patch(`/change-requests/${request.id}`)
      .send({ decision: 'reject', reason: 'Name must match your ID' })
      .expect(200);

    expect((await ctx.http().get('/v1/me').set(user.auth).expect(200)).body.displayName).toBe(
      'Stay Same',
    );
    const mine = (await ctx.http().get('/v1/me/change-requests').set(user.auth).expect(200)).body;
    expect(mine[0]).toMatchObject({ status: 'REJECTED', reason: 'Name must match your ID' });
    await ask(user, { field: 'NAME', newValue: 'Third Try' }); // a new request is allowed once the old one is closed
  });

  it('applies gender changes too, and two simultaneous decisions leave exactly one winner', async () => {
    const a = await adminWith('ADMIN');
    const b = await adminWith('SUPPORT');
    const user = await activeUser(ctx);
    await ctx.http().patch('/v1/me').set(user.auth).send({ gender: 'MALE' }).expect(200);
    const request = await ask(user, { field: 'GENDER', newValue: 'FEMALE' });

    const results = await Promise.all([
      admin(a).patch(`/change-requests/${request.id}`).send({ decision: 'approve' }),
      admin(b).patch(`/change-requests/${request.id}`).send({ decision: 'approve' }),
    ]);
    expect(results.map((r) => r.status).sort((a, b) => a - b)).toEqual([200, 409]);
    expect((await ctx.http().get('/v1/me').set(user.auth).expect(200)).body.gender).toBe('FEMALE');
    await admin(a)
      .patch('/change-requests/00000000-0000-7000-8000-000000000000')
      .send({ decision: 'approve' })
      .expect(404);
  });
});

describe('reports and the audit trail', () => {
  it('lists reports with names, resolves them once, and writes audit entries that can be searched', async () => {
    const mod = await adminWith('MODERATOR');
    const boss = await adminWith('ADMIN');
    const reporter = await activeUser(ctx, 'Reporter Person');
    const reported = await activeUser(ctx, 'Reported Person');
    await ctx
      .http()
      .post(`/v1/users/${reported.id}/report`)
      .set(reporter.auth)
      .send({ reason: 'scam', details: 'Asked for money' })
      .expect(201);

    const open = (await admin(mod).get('/reports').expect(200)).body;
    const report = open.items.find((r: { targetId: string }) => r.targetId === reported.id);
    expect(report).toMatchObject({
      targetName: 'Reported Person',
      reason: 'scam',
      details: 'Asked for money',
      reporter: { displayName: 'Reporter Person' },
    });

    await admin(mod).patch(`/reports/${report.id}`).send({ status: 'REVIEWING' }).expect(200);
    await admin(mod)
      .patch(`/reports/${report.id}`)
      .send({ status: 'ACTIONED', resolution: 'User suspended' })
      .expect(200);
    expect(
      (await admin(mod).patch(`/reports/${report.id}`).send({ status: 'DISMISSED' }).expect(409))
        .body.error.code,
    ).toBe('already_resolved');
    expect(
      (await admin(mod).get('/reports?status=ACTIONED').expect(200)).body.items.some(
        (r: { id: string }) => r.id === report.id,
      ),
    ).toBe(true);

    // Once closed, the same person may report again.
    await ctx
      .http()
      .post(`/v1/users/${reported.id}/report`)
      .set(reporter.auth)
      .send({ reason: 'scam' })
      .expect(201);

    const trail = (await admin(boss).get(`/audit-logs?entityId=${report.id}`).expect(200)).body;
    expect(trail.items.map((e: { action: string }) => e.action).sort()).toEqual([
      'report.actioned',
      'report.reviewing',
    ]);
    expect(trail.items[0].admin.displayName).toContain('MODERATOR');
    expect(
      (await admin(boss).get('/audit-logs?entityType=admin&limit=5').expect(200)).body.items.every(
        (e: { entityType: string }) => e.entityType === 'admin',
      ),
    ).toBe(true);
  });
});
