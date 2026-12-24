import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { seedReferenceData } from '../src/seed/seed.js';
import { type TestUser, activate, activeUser, signUp } from './support/helpers.js';
import { type TestContext, createTestContext } from './support/test-app.js';

let ctx: TestContext;
beforeAll(async () => {
  ctx = await createTestContext();
  await seedReferenceData(ctx.prisma);
});
afterAll(async () => {
  await ctx.close();
});

const api = (user: TestUser) => ({
  get: (path: string) => ctx.http().get(`/v1${path}`).set(user.auth),
  post: (path: string) => ctx.http().post(`/v1${path}`).set(user.auth),
  put: (path: string) => ctx.http().put(`/v1${path}`).set(user.auth),
  delete: (path: string) => ctx.http().delete(`/v1${path}`).set(user.auth),
  patch: (path: string) => ctx.http().patch(`/v1${path}`).set(user.auth),
});

/** a asks, b accepts. */
async function befriend(a: TestUser, b: TestUser): Promise<string> {
  const request = (await api(a).post('/connections').send({ userId: b.id }).expect(201)).body;
  await api(b).post(`/connections/${request.id}/respond`).send({ action: 'accept' }).expect(200);
  return request.id;
}

describe('approval gate', () => {
  it('keeps people with a pending profile out of the social features, but lets them finish their profile', async () => {
    const pending = await signUp(ctx);
    const other = await activeUser(ctx);

    await api(pending).get('/me').expect(200);
    const blocked = await api(pending).get('/connections').expect(403);
    expect(blocked.body.error.code).toBe('profile_pending_approval');
    await api(pending).post('/connections').send({ userId: other.id }).expect(403);
    await api(pending).get(`/users/${other.id}`).expect(403);

    await activate(ctx, pending);
    await api(pending).get('/connections').expect(200);
  });
});

describe('friend code', () => {
  it('gives each person one stable code, valid for three days', async () => {
    const user = await activeUser(ctx);
    const first = (await api(user).post('/me/friend-code').expect(200)).body;
    const again = (await api(user).post('/me/friend-code').expect(200)).body;
    expect(first.code).toMatch(/^[A-HJKMNP-Z2-9]{8}$/);
    expect(again.code).toBe(first.code);
    const days = (new Date(first.expiresAt).getTime() - Date.now()) / 86_400_000;
    expect(days).toBeGreaterThan(2.9);
    expect(days).toBeLessThanOrEqual(3);
  });

  it('issues a new code after the old one expires', async () => {
    const user = await activeUser(ctx);
    const first = (await api(user).post('/me/friend-code').expect(200)).body;
    await ctx.prisma.friendInvite.updateMany({
      where: { userId: user.id },
      data: { expiresAt: new Date(Date.now() - 1000) },
    });
    const second = (await api(user).post('/me/friend-code').expect(200)).body;
    expect(second.code).not.toBe(first.code);
  });

  it('gives a code its full three days again when it is copied or shared', async () => {
    const user = await activeUser(ctx);
    const { code } = (await api(user).post('/me/friend-code').expect(200)).body;
    const soon = new Date(Date.now() + 60_000);
    await ctx.prisma.friendInvite.update({ where: { code }, data: { expiresAt: soon } });

    const renewed = (await api(user).post('/me/friend-code/renew').expect(200)).body;
    expect(renewed.code).toBe(code);
    expect(new Date(renewed.expiresAt).getTime()).toBeGreaterThan(Date.now() + 2 * 86_400_000);

    // Expired while the page was open: a new code is handed over instead of a dead one.
    await ctx.prisma.friendInvite.update({ where: { code }, data: { expiresAt: new Date(0) } });
    expect((await api(user).post('/me/friend-code/renew').expect(200)).body.code).not.toBe(code);
  });

  it('lets a friend find the owner by the code (any letter case) without leaking private data', async () => {
    const owner = await activeUser(ctx, 'Code Owner');
    const seeker = await activeUser(ctx);
    const { code } = (await api(owner).post('/me/friend-code').expect(200)).body;

    const found = (
      await api(seeker).post('/friends/lookup').send({ code: code.toLowerCase() }).expect(200)
    ).body;
    expect(found.user).toMatchObject({ id: owner.id, displayName: 'Code Owner' });
    expect(found.relationship).toEqual({ state: 'none', connectionId: null });
    expect(JSON.stringify(found)).not.toContain(owner.email);
  });

  it('rejects bad, expired, own and blocked codes with the same answer', async () => {
    const owner = await activeUser(ctx);
    const seeker = await activeUser(ctx);
    const { code } = (await api(owner).post('/me/friend-code').expect(200)).body;

    await api(seeker).post('/friends/lookup').send({ code: 'short' }).expect(400);
    expect(
      (await api(seeker).post('/friends/lookup').send({ code: 'ZZZZZZZZ' }).expect(404)).body.error
        .code,
    ).toBe('code_not_found');
    await api(owner).post('/friends/lookup').send({ code }).expect(404); // your own code

    await api(owner).put(`/users/${seeker.id}/block`).expect(204);
    await api(seeker).post('/friends/lookup').send({ code }).expect(404);
    await api(owner).delete(`/users/${seeker.id}/block`).expect(204);

    await ctx.prisma.friendInvite.updateMany({
      where: { userId: owner.id },
      data: { expiresAt: new Date(Date.now() - 1000) },
    });
    await api(seeker).post('/friends/lookup').send({ code }).expect(404);
  });
});

describe('connections', () => {
  it('request, notify, accept: both sides see each other, and the asker is told', async () => {
    const a = await activeUser(ctx, 'Alice');
    const b = await activeUser(ctx, 'Bob');

    const req = (await api(a).post('/connections').send({ userId: b.id }).expect(201)).body;
    expect(req.status).toBe('PENDING');

    const incoming = (await api(b).get('/connections/requests').expect(200)).body;
    expect(incoming.items).toHaveLength(1);
    expect(incoming.items[0].user).toMatchObject({ id: a.id, displayName: 'Alice' });
    expect((await api(a).get('/connections/sent').expect(200)).body.items[0].user.id).toBe(b.id);

    const note = (await api(b).get('/notifications').expect(200)).body.items[0];
    expect(note).toMatchObject({ type: 'connection_request', readAt: null });
    expect((await api(b).get('/notifications/unread-count').expect(200)).body.count).toBe(1);

    await api(b).post(`/connections/${req.id}/respond`).send({ action: 'accept' }).expect(200);
    expect((await api(a).get('/connections').expect(200)).body.items[0].user.id).toBe(b.id);
    expect((await api(b).get('/connections').expect(200)).body.items[0].user.id).toBe(a.id);
    expect((await api(a).get('/notifications').expect(200)).body.items[0].type).toBe(
      'connection_accepted',
    );
    expect((await api(b).get('/connections/requests').expect(200)).body.items).toHaveLength(0);
  });

  it('refuses duplicates and self-requests', async () => {
    const a = await activeUser(ctx);
    const b = await activeUser(ctx);
    await api(a).post('/connections').send({ userId: b.id }).expect(201);
    expect(
      (await api(a).post('/connections').send({ userId: b.id }).expect(409)).body.error.code,
    ).toBe('request_exists');
    expect(
      (await api(a).post('/connections').send({ userId: a.id }).expect(400)).body.error.code,
    ).toBe('cannot_connect_self');
  });

  it('turns a request towards someone who already asked me into a friendship', async () => {
    const a = await activeUser(ctx);
    const b = await activeUser(ctx);
    await api(a).post('/connections').send({ userId: b.id }).expect(201);
    const mutual = (await api(b).post('/connections').send({ userId: a.id }).expect(201)).body;
    expect(mutual.status).toBe('ACCEPTED');
    expect(
      await ctx.prisma.connection.count({
        where: { OR: [{ requesterId: a.id }, { requesterId: b.id }] },
      }),
    ).toBeGreaterThanOrEqual(1);
  });

  it('keeps exactly one row per pair even when both ask at the same moment', async () => {
    const a = await activeUser(ctx);
    const b = await activeUser(ctx);
    await Promise.all([
      api(a).post('/connections').send({ userId: b.id }),
      api(b).post('/connections').send({ userId: a.id }),
    ]);
    const rows = await ctx.prisma.connection.findMany({
      where: {
        OR: [
          { requesterId: a.id, addresseeId: b.id },
          { requesterId: b.id, addresseeId: a.id },
        ],
      },
    });
    expect(rows).toHaveLength(1);
  });

  it('lets only the addressee answer, and only once', async () => {
    const a = await activeUser(ctx);
    const b = await activeUser(ctx);
    const c = await activeUser(ctx);
    const req = (await api(a).post('/connections').send({ userId: b.id }).expect(201)).body;

    await api(a).post(`/connections/${req.id}/respond`).send({ action: 'accept' }).expect(404); // the asker cannot accept
    await api(c).post(`/connections/${req.id}/respond`).send({ action: 'accept' }).expect(404); // a stranger cannot
    await api(b).post(`/connections/${req.id}/respond`).send({ action: 'accept' }).expect(200);
    expect(
      (await api(b).post(`/connections/${req.id}/respond`).send({ action: 'decline' }).expect(409))
        .body.error.code,
    ).toBe('already_answered');
  });

  it('after a decline, the asker cannot keep asking for 30 days', async () => {
    const a = await activeUser(ctx);
    const b = await activeUser(ctx);
    const req = (await api(a).post('/connections').send({ userId: b.id }).expect(201)).body;
    await api(b).post(`/connections/${req.id}/respond`).send({ action: 'decline' }).expect(200);

    expect(
      (await api(a).post('/connections').send({ userId: b.id }).expect(403)).body.error.code,
    ).toBe('request_declined');
    await ctx.prisma.connection.update({
      where: { id: req.id },
      data: { respondedAt: new Date(Date.now() - 31 * 86_400_000) },
    });
    const again = await api(a).post('/connections').send({ userId: b.id }).expect(201);
    expect(again.body.status).toBe('PENDING');
  });

  it('either side can remove a friendship, and a sender can cancel; strangers cannot', async () => {
    const a = await activeUser(ctx);
    const b = await activeUser(ctx);
    const c = await activeUser(ctx);
    const id = await befriend(a, b);
    await api(c).delete(`/connections/${id}`).expect(404);
    await api(b).delete(`/connections/${id}`).expect(204);
    expect((await api(a).get('/connections').expect(200)).body.items).toHaveLength(0);

    const pending = (await api(a).post('/connections').send({ userId: c.id }).expect(201)).body;
    await api(a).delete(`/connections/${pending.id}`).expect(204);
    expect((await api(c).get('/connections/requests').expect(200)).body.items).toHaveLength(0);
  });

  it('cannot reach people who are pending approval, missing, or unknown', async () => {
    const a = await activeUser(ctx);
    const pending = await signUp(ctx);
    await api(a).post('/connections').send({ userId: pending.id }).expect(404);
    await api(a)
      .post('/connections')
      .send({ userId: '00000000-0000-7000-8000-000000000000' })
      .expect(404);
    await api(a).post('/connections').send({ userId: 'not-a-uuid' }).expect(400);
  });

  it('pages through friends with a cursor', async () => {
    const me = await activeUser(ctx);
    const friends = await Promise.all([activeUser(ctx), activeUser(ctx), activeUser(ctx)]);
    for (const f of friends) await befriend(f, me);

    const first = (await api(me).get('/connections?limit=2').expect(200)).body;
    expect(first.items).toHaveLength(2);
    expect(first.nextCursor).toBeTruthy();
    const second = (
      await api(me).get(`/connections?limit=2&cursor=${first.nextCursor}`).expect(200)
    ).body;
    expect(second.items).toHaveLength(1);
    expect(second.nextCursor).toBeNull();

    const ids = [...first.items, ...second.items].map((i: { user: { id: string } }) => i.user.id);
    expect(new Set(ids)).toEqual(new Set(friends.map((f) => f.id)));
  });
});

describe('blocking', () => {
  it('ends the friendship and hides both people from each other everywhere', async () => {
    const a = await activeUser(ctx, 'Blocker');
    const b = await activeUser(ctx, 'Blocked');
    await befriend(a, b);

    await api(a).put(`/users/${b.id}/block`).expect(204);
    await api(a).put(`/users/${b.id}/block`).expect(204); // idempotent
    expect((await api(a).get('/connections').expect(200)).body.items).toHaveLength(0);

    await api(b).get(`/users/${a.id}`).expect(404);
    await api(a).get(`/users/${b.id}`).expect(404);
    await api(b).post('/connections').send({ userId: a.id }).expect(404);
    await api(a).post('/connections').send({ userId: b.id }).expect(404);

    const list = (await api(a).get('/me/blocked').expect(200)).body;
    expect(list.items).toHaveLength(1);
    expect(list.items[0].user.displayName).toBe('Blocked');

    await api(a).delete(`/users/${b.id}/block`).expect(204);
    await api(a).get(`/users/${b.id}`).expect(200);
    expect((await api(a).get('/me/blocked').expect(200)).body.items).toHaveLength(0);
  });

  it('refuses blocking yourself or someone who does not exist', async () => {
    const a = await activeUser(ctx);
    expect((await api(a).put(`/users/${a.id}/block`).expect(400)).body.error.code).toBe(
      'cannot_block_self',
    );
    await api(a).put('/users/00000000-0000-7000-8000-000000000000/block').expect(404);
  });
});

describe('reporting people', () => {
  it('queues a report once per person, and rejects nonsense', async () => {
    const a = await activeUser(ctx);
    const b = await activeUser(ctx);
    await api(a)
      .post(`/users/${b.id}/report`)
      .send({ reason: 'harassment', details: 'Kept messaging me.' })
      .expect(201);
    expect(
      (await api(a).post(`/users/${b.id}/report`).send({ reason: 'spam' }).expect(409)).body.error
        .code,
    ).toBe('already_reported');
    await api(a).post(`/users/${a.id}/report`).send({ reason: 'spam' }).expect(400);
    await api(a).post(`/users/${b.id}/report`).send({ reason: 'because' }).expect(400);

    const row = await ctx.prisma.report.findFirstOrThrow({ where: { reporterId: a.id } });
    expect(row).toMatchObject({
      targetType: 'USER',
      targetId: b.id,
      status: 'OPEN',
      reason: 'harassment',
    });
    // A different person can still report the same user.
    const c = await activeUser(ctx);
    await api(c).post(`/users/${b.id}/report`).send({ reason: 'spam' }).expect(201);
  });
});

describe('public profile', () => {
  it('shows what others may see, a five-year age window, and never private fields', async () => {
    const owner = await activeUser(ctx, 'Public Person');
    await api(owner)
      .patch('/me')
      .send({ bio: 'Hello there', dateOfBirth: '1999-03-01', gender: 'FEMALE', university: 'LUMS' })
      .expect(200);
    const viewer = await activeUser(ctx);

    const profile = (await api(viewer).get(`/users/${owner.id}`).expect(200)).body;
    expect(profile).toMatchObject({
      displayName: 'Public Person',
      bio: 'Hello there',
      university: 'LUMS',
      relationship: { state: 'none' },
    });
    expect(profile.ageRange).toMatch(/^\d{2}-\d{2}$/);

    const raw = JSON.stringify(profile);
    for (const secret of [owner.email, '1999', 'FEMALE', 'passwordHash', 'PENDING_APPROVAL'])
      expect(raw).not.toContain(secret);
    expect(Object.keys(profile)).not.toEqual(
      expect.arrayContaining(['email', 'dateOfBirth', 'gender', 'status']),
    );
  });

  it('shows only approved photos, and the relationship to the viewer', async () => {
    const owner = await activeUser(ctx);
    for (const status of ['APPROVED', 'PENDING'] as const) {
      await ctx.prisma.userPhoto.create({
        data: {
          userId: owner.id,
          key: `users/${owner.id}/photos/${status}.jpg`,
          position: status === 'APPROVED' ? 0 : 1,
          isMain: status === 'APPROVED',
          status,
        },
      });
    }
    const viewer = await activeUser(ctx);
    const profile = (await api(viewer).get(`/users/${owner.id}`).expect(200)).body;
    expect(profile.photos).toHaveLength(1);

    await api(viewer).post('/connections').send({ userId: owner.id }).expect(201);
    expect((await api(viewer).get(`/users/${owner.id}`).expect(200)).body.relationship.state).toBe(
      'request_sent',
    );
    expect((await api(owner).get(`/users/${viewer.id}`).expect(200)).body.relationship.state).toBe(
      'request_received',
    );
  });

  it('is not found for pending, suspended or missing people', async () => {
    const viewer = await activeUser(ctx);
    const pending = await signUp(ctx);
    const suspended = await activeUser(ctx);
    await ctx.prisma.user.update({ where: { id: suspended.id }, data: { status: 'SUSPENDED' } });
    await api(viewer).get(`/users/${pending.id}`).expect(404);
    await api(viewer).get(`/users/${suspended.id}`).expect(404);
    await api(viewer).get('/users/00000000-0000-7000-8000-000000000000').expect(404);
  });

  it('localises names for Arabic readers', async () => {
    const owner = await activeUser(ctx);
    const skills = (await ctx.http().get('/v1/skills?lang=en').expect(200)).body;
    const photography = skills.find((s: { slug: string }) => s.slug === 'photography');
    await api(owner)
      .put('/me/skills')
      .send({ teach: [photography.id], learn: [] })
      .expect(200);
    const viewer = await activeUser(ctx);

    expect((await api(viewer).get(`/users/${owner.id}`).expect(200)).body.teach).toEqual([
      'Photography',
    ]);
    expect((await api(viewer).get(`/users/${owner.id}?lang=ar`).expect(200)).body.teach).toEqual([
      'التصوير',
    ]);
  });
});

describe('notifications', () => {
  async function seedNotifications(user: TestUser, count: number) {
    for (let i = 0; i < count; i += 1) {
      await ctx.prisma.notification.create({
        data: { userId: user.id, type: 'test', title: `n${i}` },
      });
    }
  }

  it('lists newest first with a cursor, counts unread, and marks read', async () => {
    const user = await activeUser(ctx);
    await seedNotifications(user, 5);

    const page1 = (await api(user).get('/notifications?limit=3').expect(200)).body;
    expect(page1.items.map((n: { title: string }) => n.title)).toEqual(['n4', 'n3', 'n2']);
    const page2 = (
      await api(user).get(`/notifications?limit=3&cursor=${page1.nextCursor}`).expect(200)
    ).body;
    expect(page2.items.map((n: { title: string }) => n.title)).toEqual(['n1', 'n0']);
    expect(page2.nextCursor).toBeNull();

    expect((await api(user).get('/notifications/unread-count').expect(200)).body.count).toBe(5);
    expect(
      (
        await api(user)
          .post('/notifications/read')
          .send({ ids: [page1.items[0].id] })
          .expect(200)
      ).body.count,
    ).toBe(1);
    expect((await api(user).get('/notifications/unread-count').expect(200)).body.count).toBe(4);
    expect(
      (await api(user).post('/notifications/read').send({ all: true }).expect(200)).body.count,
    ).toBe(4);
    expect((await api(user).get('/notifications/unread-count').expect(200)).body.count).toBe(0);
    await api(user).post('/notifications/read').send({}).expect(400);
  });

  it("never lets someone read or mark another person's notifications", async () => {
    const owner = await activeUser(ctx);
    const other = await activeUser(ctx);
    await seedNotifications(owner, 1);
    const id = (await api(owner).get('/notifications').expect(200)).body.items[0].id;
    expect(
      (
        await api(other)
          .post('/notifications/read')
          .send({ ids: [id] })
          .expect(200)
      ).body.count,
    ).toBe(0);
    expect((await api(other).get('/notifications').expect(200)).body.items).toHaveLength(0);
    expect((await api(owner).get('/notifications/unread-count').expect(200)).body.count).toBe(1);
  });

  it('is available to people whose profile is pending (the approval message arrives there)', async () => {
    const pending = await signUp(ctx);
    await api(pending).get('/notifications').expect(200);
    await api(pending).get('/notifications/unread-count').expect(200);
  });
});

describe('push devices', () => {
  it('registers a token, and moves it when the phone is used by another account', async () => {
    const first = await activeUser(ctx);
    const second = await activeUser(ctx);
    const token = 'ExponentPushToken[abcdefghijklmnop]';

    const device = (
      await api(first)
        .post('/devices')
        .send({ platform: 'android', pushToken: token, appVersion: '1.0.0' })
        .expect(200)
    ).body;
    expect(device).toMatchObject({ platform: 'android', appVersion: '1.0.0' });
    await api(first).post('/devices').send({ platform: 'android', pushToken: token }).expect(200); // same phone again: no duplicate
    expect(await ctx.prisma.device.count({ where: { pushToken: token } })).toBe(1);

    await api(second).post('/devices').send({ platform: 'android', pushToken: token }).expect(200);
    expect(
      (await ctx.prisma.device.findUniqueOrThrow({ where: { pushToken: token } })).userId,
    ).toBe(second.id);
    await api(first).delete(`/devices/${device.id}`).expect(404); // no longer theirs
    await api(second).delete(`/devices/${device.id}`).expect(204);
    await api(first).post('/devices').send({ platform: 'windows', pushToken: token }).expect(400);
  });
});
