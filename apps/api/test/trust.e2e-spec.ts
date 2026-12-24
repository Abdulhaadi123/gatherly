import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { BadgesService } from '../src/modules/badges/badges.service.js';
import { FaceReader } from '../src/infrastructure/faces/face-reader.js';
import { seedReferenceData } from '../src/seed/seed.js';
import { type TestAdmin, type TestUser, activeUser, createAdmin } from './support/helpers.js';
import { type TestContext, createTestContext } from './support/test-app.js';

let ctx: TestContext;
let admin: TestAdmin;
let cityId: string;

beforeAll(async () => {
  ctx = await createTestContext();
  await seedReferenceData(ctx.prisma);
  cityId = (await ctx.http().get('/v1/cities').expect(200)).body[0].id;
  admin = await createAdmin(ctx, 'SUPER_ADMIN');
});
afterAll(async () => {
  await ctx.close();
});

const api = (u: TestUser) => ({
  get: (path: string) => ctx.http().get(`/v1${path}`).set(u.auth),
  post: (path: string, body: object = {}) => ctx.http().post(`/v1${path}`).set(u.auth).send(body),
  put: (path: string, body: object = {}) => ctx.http().put(`/v1${path}`).set(u.auth).send(body),
  delete: (path: string) => ctx.http().delete(`/v1${path}`).set(u.auth),
});
const back = {
  get: (path: string) => ctx.http().get(`/v1/admin${path}`).set(admin.auth),
  post: (path: string, body: object = {}) =>
    ctx.http().post(`/v1/admin${path}`).set(admin.auth).send(body),
};

async function person(name: string, extra: { photo?: boolean } = {}): Promise<TestUser> {
  const user = await activeUser(ctx, name);
  await ctx.prisma.user.update({ where: { id: user.id }, data: { cityId } });
  if (extra.photo !== false) await addPhoto(user, true);
  return user;
}

async function addPhoto(user: TestUser, isMain: boolean): Promise<string> {
  const photo = await ctx.prisma.userPhoto.create({
    data: {
      userId: user.id,
      key: `photos/${user.id}/${randomUUID()}.jpg`,
      position: await ctx.prisma.userPhoto.count({ where: { userId: user.id } }),
      isMain,
      status: 'APPROVED',
    },
  });
  return photo.id;
}

const makeMain = (u: TestUser, photoId: string) =>
  ctx.http().patch(`/v1/me/photos/${photoId}`).set(u.auth).send({ isMain: true }).expect(200);

const profile = async (viewer: TestUser, of: TestUser) =>
  (await api(viewer).get(`/users/${of.id}`).expect(200)).body;
const score = (by: TestUser, of: TestUser, value: number) =>
  api(by).put(`/users/${of.id}/trust-score`, { score: value });
const noteTypes = async (u: TestUser) =>
  (await api(u).get('/notifications').expect(200)).body.items.map((n: { type: string }) => n.type);

describe('trust score', () => {
  it('is the average of what members gave, and only my own score is shown back', async () => {
    const ayla = await person('Ayla');
    const one = await person('One');
    const two = await person('Two');

    expect((await profile(one, ayla)).trust).toEqual({
      average: 0,
      count: 0,
      mine: null,
      canRate: true,
    });
    expect((await score(one, ayla, 5).expect(200)).body).toEqual({
      average: 5,
      count: 1,
      mine: 5,
      canRate: true,
    });
    await score(two, ayla, 2).expect(200);
    // Changing my mind replaces my score rather than adding one.
    expect((await score(one, ayla, 3).expect(200)).body).toEqual({
      average: 2.5,
      count: 2,
      mine: 3,
      canRate: true,
    });

    expect((await profile(two, ayla)).trust).toEqual({
      average: 2.5,
      count: 2,
      mine: 2,
      canRate: true,
    });
    expect((await api(ayla).get('/me').expect(200)).body).toMatchObject({
      trustScore: 2.5,
      trustCount: 2,
    });
    // Nobody is told who scored them.
    expect(await noteTypes(ayla)).toEqual([]);
  });

  it('allows three new people a day, and changing a score does not use one up', async () => {
    const me = await person('Generous');
    const others = await Promise.all(['A1', 'A2', 'A3', 'A4'].map((n) => person(n)));
    for (const other of others.slice(0, 3)) await score(me, other, 4).expect(200);

    const refused = await score(me, others[3]!, 4).expect(429);
    expect(refused.body.error.code).toBe('trust_limit_reached');
    await score(me, others[0]!, 1).expect(200);
    expect((await profile(me, others[3]!)).trust.count).toBe(0);
  });

  it('refuses myself, a blocked person, somebody unknown and a score off the scale', async () => {
    const me = await person('Careful');
    const blocker = await person('Blocker');
    await api(blocker).put(`/users/${me.id}/block`).expect(204);

    expect((await score(me, me, 5).expect(400)).body.error.code).toBe('cannot_score_self');
    await score(me, blocker, 5).expect(404);
    await api(me).put(`/users/${randomUUID()}/trust-score`, { score: 5 }).expect(404);
    await score(me, blocker, 0).expect(400);
    await score(me, blocker, 6).expect(400);
  });
});

describe('badges', () => {
  it('names a verified host, a top-rated host and a circle admin', async () => {
    const star = await person('Star');
    const looker = await person('Looker');
    expect((await profile(looker, star)).badges).toEqual([]);

    await ctx.prisma.event.create({
      data: {
        hostId: star.id,
        cityId,
        title: 'Last week',
        description: 'A walk that already happened.',
        coverKey: 'events/cover.jpg',
        category: 'SOCIAL',
        areaText: 'Old town',
        venueText: 'Park',
        startsAt: new Date(Date.now() - 7 * 86_400_000),
        endsAt: new Date(Date.now() - 7 * 86_400_000 + 3_600_000),
      },
    });
    await ctx.prisma.user.update({
      where: { id: star.id },
      data: { hostRatingAvg: 4.8, hostRatingCount: 3 },
    });
    await ctx.prisma.community.create({
      data: {
        name: `Walkers ${randomUUID().slice(0, 4)}`,
        description: 'People who walk.',
        category: 'SPORTS_FITNESS',
        coverKey: 'circles/cover.jpg',
        status: 'APPROVED',
        cityId,
        createdById: star.id,
        members: { create: { userId: star.id, role: 'OWNER', status: 'ACTIVE' } },
        memberCount: 1,
      },
    });

    // "Verified host" needs the verified photo too.
    expect((await profile(looker, star)).badges).toEqual(['community_admin', 'top_rated_host']);
    // The admin badge says which circle.
    const shown = await profile(looker, star);
    expect(shown.adminOf).toMatch(/^Walkers /);
    expect(shown.leads).toMatchObject([{ name: shown.adminOf, memberCount: 1 }]);
    // Who chose not to be named as the one who runs it, is not named by a badge either.
    const walkers = { where: { createdById: star.id } };
    await ctx.prisma.community.updateMany({ ...walkers, data: { showCreator: false } });
    expect(await profile(looker, star)).toMatchObject({
      badges: ['top_rated_host'],
      adminOf: null,
      leads: [],
    });
    expect((await profile(star, star)).leads).toHaveLength(1);
    await ctx.prisma.community.updateMany({ ...walkers, data: { showCreator: true } });
    await ctx.prisma.user.update({ where: { id: star.id }, data: { isPhotoVerified: true } });
    expect((await profile(looker, star)).badges).toEqual([
      'community_admin',
      'verified_host',
      'top_rated_host',
    ]);
  });

  it('the first people let in are founding members, up to the limit', async () => {
    const waiting = await Promise.all(
      ['First', 'Second', 'Third'].map(async (name) => {
        const user = await person(name);
        await ctx.prisma.user.update({
          where: { id: user.id },
          data: { status: 'PENDING_APPROVAL', onboardingCompletedAt: new Date() },
        });
        return user;
      }),
    );
    const badges = ctx.app.get(BadgesService);
    vi.spyOn(badges, 'founders', 'get').mockReturnValue(2);
    // At the same moment, by two moderators: still only two places.
    await Promise.all(waiting.map((u) => back.post(`/users/${u.id}/approve`).expect(200)));
    vi.restoreAllMocks();
    const kinds = await Promise.all(waiting.map((u) => badges.of(u.id)));
    expect(kinds.flat()).toEqual(['FOUNDING_MEMBER', 'FOUNDING_MEMBER']);
  });

  it('an administrator gives and takes the moderator badge, and it comes first', async () => {
    const helper = await person('Helper');
    const looker = await person('Watcher');
    await ctx.prisma.userBadge.create({ data: { userId: helper.id, kind: 'FOUNDING_MEMBER' } });
    await back.post(`/users/${helper.id}/moderator-badge`, { on: true }).expect(200);
    await back.post(`/users/${helper.id}/moderator-badge`, { on: true }).expect(200);
    expect((await profile(looker, helper)).badges).toEqual(['moderator', 'founding_member']);
    expect((await back.get(`/users/${helper.id}`).expect(200)).body.badges.toSorted()).toEqual([
      'FOUNDING_MEMBER',
      'MODERATOR',
    ]);
    await back.post(`/users/${helper.id}/moderator-badge`, { on: false }).expect(200);
    expect((await profile(looker, helper)).badges).toEqual(['founding_member']);
    expect((await api(helper).post(`/admin/users/${helper.id}/moderator-badge`)).status).toBe(401);
  });
});

describe('a host who has been reviewed', () => {
  it('shows the score from their events and cannot be scored from the profile', async () => {
    const [viewer, host] = [await person('viewer'), await person('reviewed')];
    await score(viewer, host, 2).expect(200);
    await ctx.prisma.user.update({
      where: { id: host.id },
      data: { hostRatingAvg: 4.6, hostRatingCount: 5 },
    });

    expect((await profile(viewer, host)).trust).toEqual({
      average: 4.6,
      count: 5,
      mine: null,
      canRate: false,
    });
    const refused = await score(viewer, host, 5).expect(400);
    expect(refused.body.error.code).toBe('scored_by_events');
    const own = await api(host).get('/me').expect(200);
    expect([own.body.trustScore, own.body.trustCount]).toEqual([4.6, 5]);
  });
});

type Face = { descriptor: number[]; turn: number; size: number };
/** `who` stands for somebody's looks: the same number is the same person. */
const face = (who: number, turn = 0): Face => ({ descriptor: [who], turn, size: 0.4 });
const TURN = { front: 0, left: 0.3, right: -0.3 };

/** Puts `faces` in a stored picture. */
const picture = (key: string, faces: Face[]) =>
  ctx.storage.simulateUpload(key, 200_000, 'image/jpeg', Buffer.from(JSON.stringify(faces)));

const begin = async (user: TestUser) =>
  (await api(user).post('/me/face-check/start').expect(201)).body as {
    id: string;
    moves: Array<keyof typeof TURN>;
    uploads: Array<{ key: string }>;
  };

/** Follows the prompts, as a person who looks like `who`, and sends the pictures. */
async function check(user: TestUser, who: number | ((turn: number) => Face[])) {
  const started = await begin(user);
  started.moves.forEach((move, at) =>
    picture(
      started.uploads[at]!.key,
      typeof who === 'number' ? [face(who, TURN[move])] : who(TURN[move]),
    ),
  );
  const keys = started.uploads.map((u) => u.key);
  const sent = await api(user).post('/me/face-check', { id: started.id });
  return { ...started, keys, sent };
}

const checkOf = async (user: TestUser) => (await api(user).get('/me/face-check').expect(200)).body;
/** What came out once our server has compared the pictures. */
async function outcome(user: TestUser) {
  await expect.poll(async () => (await checkOf(user)).status).not.toBe('checking');
  return checkOf(user);
}
const queued = async (user: TestUser) =>
  (await back.get('/face-checks?limit=50').expect(200)).body.items.find(
    (c: { user: { id: string } }) => c.user.id === user.id,
  );

/** Somebody with a main photo of themselves (they look like 1). */
async function pictured(name: string): Promise<TestUser> {
  const user = await person(name);
  const main = await ctx.prisma.userPhoto.findFirstOrThrow({ where: { userId: user.id } });
  picture(main.key, [face(1)]);
  return user;
}

describe('face check', () => {
  it('gives the tick by itself to the person in the photo, and throws the pictures away', async () => {
    const me = await pictured('Myself');
    expect(await checkOf(me)).toEqual({
      status: 'none',
      reason: null,
      problem: null,
      submittedAt: null,
    });
    const { keys, moves, sent } = await check(me, 1.1);
    expect(moves).toHaveLength(5);
    expect(sent.status).toBe(201);
    expect((await outcome(me)).status).toBe('approved');
    expect((await api(me).get('/me').expect(200)).body.isPhotoVerified).toBe(true);
    expect(keys.some((key) => ctx.storage.has(key))).toBe(false);
    expect(await noteTypes(me)).toContain('photo_verified');
    const row = await ctx.prisma.faceVerification.findFirstOrThrow({ where: { userId: me.id } });
    expect(row).toMatchObject({ status: 'APPROVED', automatic: true, reviewedById: null });
    expect(row.distance).toBeCloseTo(0.1);
    expect((await api(me).post('/me/face-check/start')).body.error.code).toBe(
      'photo_already_verified',
    );
  });

  it('says what to do better, without a person and without a notification', async () => {
    const me = await pictured('Unlucky');
    await check(me, () => []);
    expect(await outcome(me)).toMatchObject({ status: 'rejected', problem: 'NO_FACE' });
    await check(me, (turn) => [face(1, turn), face(2)]);
    expect(await outcome(me)).toMatchObject({ status: 'rejected', problem: 'MANY_FACES' });
    const { keys } = await check(me, () => [face(1)]);
    expect(await outcome(me)).toMatchObject({ status: 'rejected', problem: 'MOVES_MISSED' });
    expect(keys.some((key) => ctx.storage.has(key))).toBe(false);
    expect(await noteTypes(me)).not.toContain('photo_verification_rejected');

    await check(me, 1);
    expect((await outcome(me)).status).toBe('approved');
  });

  it('asks a person when the faces differ, who can still say yes', async () => {
    const me = await pictured('New Haircut');
    const { keys } = await check(me, 1.7);
    expect((await outcome(me)).status).toBe('pending');
    expect((await api(me).post('/me/face-check/start')).body.error.code).toBe('check_pending');

    const waiting = await queued(me);
    expect(waiting).toMatchObject({ photoChanged: false, automatic: false });
    expect(waiting.frameUrls).toHaveLength(5);
    expect(waiting.distance).toBeCloseTo(0.7);
    await back.post(`/face-checks/${waiting.id}/approve`).expect(200);
    expect((await checkOf(me)).status).toBe('approved');
    expect(keys.some((key) => ctx.storage.has(key))).toBe(false);
    await back.post(`/face-checks/${waiting.id}/approve`).expect(409);
  });

  it('can be sent once, in time, and only with every picture', async () => {
    const me = await pictured('Hasty');
    const started = await begin(me);
    expect((await api(me).post('/me/face-check', { id: started.id })).body.error.code).toBe(
      'photo_not_uploaded',
    );
    expect((await api(me).post('/me/face-check', { id: started.id })).body.error.code).toBe(
      'face_check_expired',
    );
    const other = await pictured('Somebody');
    const theirs = await begin(other);
    expect((await api(me).post('/me/face-check', { id: theirs.id })).status).toBe(409);
  });

  it('five a day', async () => {
    const me = await pictured('Keen');
    for (let at = 0; at < 5; at++) {
      await check(me, () => []);
      await outcome(me);
    }
    await api(me).post('/me/face-check/start').expect(429);
  });

  it('loses the tick when the main photo changes', async () => {
    const me = await pictured('Changer');
    const second = await addPhoto(me, false);
    await check(me, 1);
    expect((await outcome(me)).status).toBe('approved');

    await makeMain(me, second);
    expect((await api(me).get('/me').expect(200)).body.isPhotoVerified).toBe(false);
    expect((await checkOf(me)).status).toBe('none');
  });

  it('will not verify a photo that was swapped while the check waited', async () => {
    const me = await pictured('Swapper');
    const second = await addPhoto(me, false);
    const { keys } = await check(me, 2);
    await outcome(me);
    await makeMain(me, second);

    const waiting = await queued(me);
    expect(waiting.photoChanged).toBe(true);
    const res = await back.post(`/face-checks/${waiting.id}/approve`).expect(409);
    expect(res.body.error.code).toBe('photo_changed');
    expect((await api(me).get('/me').expect(200)).body.isPhotoVerified).toBe(false);
    expect(keys.some((key) => ctx.storage.has(key))).toBe(false);
  });

  it('can be turned down with a reason, and needs a photo to begin with', async () => {
    const me = await pictured('Blurry');
    await check(me, 2);
    await outcome(me);
    await back
      .post(`/face-checks/${(await queued(me)).id}/reject`, { reason: 'That is not you.' })
      .expect(200);
    expect(await checkOf(me)).toMatchObject({ status: 'rejected', reason: 'That is not you.' });
    expect(await noteTypes(me)).toContain('photo_verification_rejected');

    // Our server does not overrule a person, however alike the next pictures are.
    await check(me, 1);
    expect((await checkOf(me)).status).toBe('pending');
    await back.post(`/face-checks/${(await queued(me)).id}/approve`).expect(200);
    expect((await checkOf(me)).status).toBe('approved');

    const faceless = await person('Faceless', { photo: false });
    expect((await api(faceless).post('/me/face-check/start')).body.error.code).toBe(
      'no_main_photo',
    );
  });

  it('can have its tick taken away by a person, who then decides the next one', async () => {
    const me = await pictured('Lookalike');
    await check(me, 1);
    expect((await outcome(me)).status).toBe('approved');

    const reason = 'This is a photo of somebody else.';
    await back.post(`/users/${me.id}/unverify`, { reason }).expect(200);
    expect((await api(me).get('/me').expect(200)).body.isPhotoVerified).toBe(false);
    expect(await checkOf(me)).toMatchObject({ status: 'rejected', reason });
    expect(await noteTypes(me)).toContain('photo_verification_rejected');
    const again = await back.post(`/users/${me.id}/unverify`, { reason }).expect(409);
    expect(again.body.error.code).toBe('not_verified');

    await check(me, 1);
    expect((await checkOf(me)).status).toBe('pending');
  });

  it('goes to a person when the pictures cannot be read', async () => {
    const me = await pictured('Unreadable');
    const read = vi.spyOn(ctx.app.get(FaceReader), 'read').mockRejectedValue(new Error('stuck'));
    await check(me, 1);
    expect((await outcome(me)).status).toBe('pending');
    read.mockRestore();
    expect((await queued(me)).frameUrls).toHaveLength(5);
  });
});

describe('moderation', () => {
  it('warns with a reason the person can read', async () => {
    const me = await person('Warned');
    await back.post(`/users/${me.id}/warn`, { reason: 'Please stay on topic.' }).expect(200);
    const note = (await api(me).get('/notifications').expect(200)).body.items[0];
    expect(note).toMatchObject({ type: 'account_warning', body: 'Please stay on topic.' });
    expect((await back.get(`/users/${me.id}`).expect(200)).body.warnings).toBe(1);
  });

  it('mutes: reading works, publishing does not, until it is lifted', async () => {
    const me = await person('Muted');
    await api(me).post('/posts', { body: 'Before the mute' }).expect(201);
    await back.post(`/users/${me.id}/mute`, { hours: 24, reason: 'Spamming.' }).expect(200);

    const refused = await api(me).post('/posts', { body: 'During the mute' }).expect(403);
    expect(refused.body.error).toMatchObject({
      code: 'account_muted',
      details: { until: expect.any(String) },
    });
    await api(me).get('/posts').expect(200);
    expect((await back.get(`/users/${me.id}`).expect(200)).body.mutedUntil).toEqual(
      expect.any(String),
    );

    await back.post(`/users/${me.id}/unmute`).expect(200);
    await api(me).post('/posts', { body: 'After the mute' }).expect(201);
  });

  it('sets a tier, and only an admin may', async () => {
    const me = await person('Tiered');
    const moderator = await createAdmin(ctx, 'MODERATOR');
    await ctx
      .http()
      .post(`/v1/admin/users/${me.id}/tier`)
      .set(moderator.auth)
      .send({ tier: 2 })
      .expect(403);
    await back.post(`/users/${me.id}/tier`, { tier: 2 }).expect(200);
    expect((await back.get(`/users/${me.id}`).expect(200)).body.tier).toBe(2);
    await back.post(`/users/${me.id}/tier`, { tier: 4 }).expect(400);
  });
});

/** The newest email to somebody (the first one is their sign-up code). */
const mailTo = (u: TestUser) => [...ctx.mailer.sent].reverse().find((m) => m.to === u.email);

describe('appeals', () => {
  const appeal = (u: TestUser, over: Partial<{ password: string; message: string }> = {}) =>
    ctx
      .http()
      .post('/v1/auth/appeals')
      .send({
        email: u.email,
        password: over.password ?? u.password,
        message: over.message ?? 'I think this was a misunderstanding.',
      });
  const waiting = async (u: TestUser) =>
    (await back.get('/appeals').expect(200)).body.items.find(
      (a: { user: { id: string } }) => a.user.id === u.id,
    );

  it('is for suspended or removed accounts that know their password', async () => {
    const me = await person('Fine');
    expect((await appeal(me).expect(409)).body.error.code).toBe('nothing_to_appeal');
    await back.post(`/users/${me.id}/suspend`, { reason: 'Rude messages.' }).expect(200);
    await appeal(me, { password: 'not-the-password' }).expect(401);
    await appeal(me, { message: 'no' }).expect(400);
    await appeal(me).expect(201);
    expect((await appeal(me).expect(409)).body.error.code).toBe('appeal_pending');
  });

  it('accepted: the account opens again and they hear by email', async () => {
    const me = await person('Upheld');
    await back.post(`/users/${me.id}/ban`, { reason: 'Fake profile.' }).expect(200);
    await appeal(me).expect(201);
    const row = await waiting(me);
    expect(row.user).toMatchObject({ status: 'BANNED', statusReason: 'Fake profile.' });

    await back.post(`/appeals/${row.id}/accept`).expect(200);
    await ctx
      .http()
      .post('/v1/auth/email/login')
      .send({ email: me.email, password: me.password })
      .expect(200);
    expect(mailTo(me)?.subject).toBe('Your appeal was accepted');
    await back.post(`/appeals/${row.id}/accept`).expect(409);
  });

  it('rejected: the decision stays, with the reason in the email', async () => {
    const me = await person('Kept Out');
    await back.post(`/users/${me.id}/suspend`, { reason: 'Harassment.' }).expect(200);
    await appeal(me).expect(201);
    const row = await waiting(me);
    await back
      .post(`/appeals/${row.id}/reject`, { reason: 'The messages were clear.' })
      .expect(200);
    const login = await ctx
      .http()
      .post('/v1/auth/email/login')
      .send({ email: me.email, password: me.password })
      .expect(403);
    expect(login.body.error.code).toBe('account_suspended');
    expect(mailTo(me)?.text).toContain('The messages were clear.');
  });
});

describe('deleting an account', () => {
  it('takes the face check and the scores about them away', async () => {
    const me = await pictured('Leaving');
    const friend = await person('Staying');
    await score(friend, me, 5).expect(200);
    const { keys } = await check(me, 2);
    await outcome(me);

    await api(me).post('/me/delete-account', { password: me.password }).expect(204);
    expect(keys.some((key) => ctx.storage.has(key))).toBe(false);
    expect(await ctx.prisma.faceVerification.count({ where: { userId: me.id } })).toBe(0);
    expect(await ctx.prisma.trustRating.count({ where: { rateeId: me.id } })).toBe(0);
  });
});
