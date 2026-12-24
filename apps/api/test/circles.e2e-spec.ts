import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { seedReferenceData } from '../src/seed/seed.js';
import {
  type TestAdmin,
  type TestUser,
  activeUser,
  createAdmin,
  signUp,
} from './support/helpers.js';
import { type TestContext, createTestContext } from './support/test-app.js';

let ctx: TestContext;
let admin: TestAdmin;
let support: TestAdmin;
let cities: Array<{ id: string; name: string }>;
let skills: Array<{ id: string }>;

beforeAll(async () => {
  ctx = await createTestContext();
  await seedReferenceData(ctx.prisma);
  admin = await createAdmin(ctx, 'MODERATOR');
  support = await createAdmin(ctx, 'SUPPORT');
  cities = (await ctx.http().get('/v1/cities').expect(200)).body;
  skills = (await ctx.http().get('/v1/skills').expect(200)).body;
});
afterAll(async () => {
  await ctx.close();
});

const api = (u: TestUser) => ({
  get: (path: string) => ctx.http().get(`/v1${path}`).set(u.auth),
  post: (path: string) => ctx.http().post(`/v1${path}`).set(u.auth),
  put: (path: string) => ctx.http().put(`/v1${path}`).set(u.auth),
  patch: (path: string) => ctx.http().patch(`/v1${path}`).set(u.auth),
  del: (path: string) => ctx.http().delete(`/v1${path}`).set(u.auth),
});
const adminApi = (a: TestAdmin) => ({
  get: (path: string) => ctx.http().get(`/v1/admin${path}`).set(a.auth),
  patch: (path: string) => ctx.http().patch(`/v1/admin${path}`).set(a.auth),
  post: (path: string) => ctx.http().post(`/v1/admin${path}`).set(a.auth),
});

/** An approved person living in `cityIndex`'s city. */
async function person(name: string, cityIndex = 0): Promise<TestUser> {
  const user = await activeUser(ctx, name);
  await ctx.prisma.user.update({ where: { id: user.id }, data: { cityId: cities[cityIndex]!.id } });
  return user;
}

/** Plays the phone: asks for a cover slot and "uploads" to storage. Returns the key. */
async function uploadCover(user: TestUser): Promise<string> {
  const ticket = (
    await api(user)
      .post('/circles/cover-upload-url')
      .send({ contentType: 'image/jpeg', sizeBytes: 200_000 })
      .expect(201)
  ).body;
  ctx.storage.simulateUpload(ticket.key, 200_000, 'image/jpeg');
  return ticket.key;
}

let counter = 0;
const uniqueName = (prefix = 'Circle') =>
  `${prefix} ${++counter}-${randomUUID().slice(0, 4)}`.slice(0, 26);

interface CircleInput {
  name?: string;
  description?: string;
  category?: string;
  skillId?: string | null;
  showCreator?: boolean;
}

/** Asserts a 201 and hands the response on. */
const created = <T extends { status: number }>(res: T): T => {
  expect(res.status).toBe(201);
  return res;
};

async function submitCircle(creator: TestUser, input: CircleInput = {}) {
  const coverKey = await uploadCover(creator);
  return api(creator)
    .post('/circles')
    .send({
      name: uniqueName(),
      description: 'A friendly place to meet.',
      category: 'HOBBIES',
      skillId: null,
      showCreator: true,
      coverKey,
      ...input,
    });
}

/** Creates a circle and gets it approved, ready for people to join. */
async function liveCircle(
  creator: TestUser,
  input: CircleInput & { requiresApproval?: boolean } = {},
): Promise<{ id: string; name: string }> {
  const { requiresApproval, ...rest } = input;
  const res = await submitCircle(creator, rest).then((r) => {
    expect(r.status).toBe(201);
    return r.body;
  });
  await adminApi(admin)
    .patch(`/circles/${res.id}`)
    .send({ decision: 'approve', requiresApproval })
    .expect(200);
  return { id: res.id, name: res.name };
}

const countOf = async (circleId: string) =>
  (await ctx.prisma.community.findUniqueOrThrow({ where: { id: circleId } })).memberCount;
const activeMembers = (circleId: string) =>
  ctx.prisma.communityMember.count({ where: { communityId: circleId, status: 'ACTIVE' } });

describe('creating a circle', () => {
  it('submits for review: the creator owns it, nobody else can see it yet', async () => {
    const creator = await person('Creator');
    const other = await person('Other');
    const skill = skills[0]!;

    const res = await submitCircle(creator, {
      name: '  Karachi   Coders ',
      skillId: skill.id,
      category: 'TECHNOLOGY',
      showCreator: false,
    }).then(created);

    expect(res.body).toMatchObject({
      name: 'Karachi Coders',
      status: 'PENDING',
      myStatus: 'owner',
      memberCount: 1,
      category: 'TECHNOLOGY',
      runBy: null,
      skill: { id: skill.id },
      city: { id: cities[0]!.id },
    });
    expect(res.body.coverUrl).toContain('http');

    // Nobody else can open it, find it, or list it. It does not exist for them.
    expect((await api(other).get(`/circles/${res.body.id}`)).status).toBe(404);
    const found = (await api(other).get('/circles?q=Karachi Coders').expect(200)).body;
    expect(found.items.map((c: { id: string }) => c.id)).not.toContain(res.body.id);
    expect((await api(other).post(`/circles/${res.body.id}/join`)).status).toBe(404);

    // The creator sees it in "mine" with its status.
    const mine = (await api(creator).get('/circles/mine').expect(200)).body;
    expect(mine.items.find((c: { id: string }) => c.id === res.body.id)?.status).toBe('PENDING');
  });

  it('applies the same rules the form shows: name length, 45 words, category, an explicit skill choice', async () => {
    const creator = await person('Strict');
    const bad = async (input: CircleInput | Record<string, unknown>) =>
      (await submitCircle(creator, input as CircleInput)).status;

    expect(await bad({ name: 'x'.repeat(27) })).toBe(400);
    expect(await bad({ name: 'ab' })).toBe(400);
    expect(await bad({ description: Array.from({ length: 46 }, () => 'word').join(' ') })).toBe(
      400,
    );
    expect(await bad({ description: Array.from({ length: 45 }, () => 'word').join(' ') })).toBe(
      201,
    );
    expect(await bad({ category: 'MAGIC' })).toBe(400);

    // The skill choice is required: leaving it out is not the same as "no specific skill" (null).
    const coverKey = await uploadCover(creator);
    const withoutSkill = await api(creator).post('/circles').send({
      name: uniqueName(),
      description: 'x y',
      category: 'OTHER',
      coverKey,
      showCreator: true,
    });
    expect(withoutSkill.status).toBe(400);
    expect(await bad({ skillId: randomUUID() })).toBe(400);
    const unknownSkill = await submitCircle(creator, { skillId: randomUUID() });
    expect(unknownSkill.body.error.code).toBe('unknown_skill');
  });

  it("checks the cover: it must be uploaded, an image, and in the creator's own folder", async () => {
    const creator = await person('Cover Check');
    const rival = await person('Rival');
    const rivalKey = await uploadCover(rival);
    const send = (coverKey: string) =>
      api(creator).post('/circles').send({
        name: uniqueName(),
        description: 'Hello there',
        category: 'SOCIAL',
        skillId: null,
        showCreator: true,
        coverKey,
      });

    expect((await send(rivalKey)).body.error.code).toBe('invalid_photo_key');
    expect(
      (await send(`users/${creator.id}/circle-covers/${randomUUID()}.jpg`)).body.error.code,
    ).toBe('photo_not_uploaded');

    const ticket = (
      await api(creator)
        .post('/circles/cover-upload-url')
        .send({ contentType: 'image/png', sizeBytes: 1000 })
        .expect(201)
    ).body;
    ctx.storage.simulateUpload(ticket.key, 1000, 'text/html');
    expect((await send(ticket.key)).body.error.code).toBe('invalid_photo');
    expect(ctx.storage.has(ticket.key)).toBe(false);

    const tooBig = await api(creator)
      .post('/circles/cover-upload-url')
      .send({ contentType: 'image/png', sizeBytes: 999_999_999 });
    expect(tooBig.body.error.code).toBe('photo_too_large');
  });

  it('needs a city, refuses a repeated name in the city, and caps circles waiting for review', async () => {
    const noCity = await activeUser(ctx, 'No City');
    expect((await submitCircle(noCity)).body.error.code).toBe('city_required');

    const creator = await person('Namer');
    const name = uniqueName('Same');
    await submitCircle(creator, { name }).then(created);
    // Different letter case, same city: refused, including from another person.
    const again = await submitCircle(await person('Copycat'), { name: name.toUpperCase() });
    expect(again.status).toBe(409);
    expect(again.body.error.code).toBe('circle_name_taken');
    // The same name in another city is fine.
    if (cities[1]) {
      await submitCircle(await person('Far Away', 1), { name }).then(created);
    }

    const eager = await person('Eager');
    for (let i = 0; i < 3; i++) await submitCircle(eager).then(created);
    const fourth = await submitCircle(eager);
    expect(fourth.status).toBe(409);
    expect(fourth.body.error.code).toBe('too_many_pending');
  });

  it('refuses two identical names created at the same moment (database-level guarantee)', async () => {
    const a = await person('Racer A');
    const b = await person('Racer B');
    const name = uniqueName('Race');
    const [x, y] = await Promise.all([submitCircle(a, { name }), submitCircle(b, { name })]);
    expect([x.status, y.status].sort()).toEqual([201, 409]);
  });

  it('keeps the cap on waiting circles when many are submitted at the same moment', async () => {
    const flooder = await person('Flooder');
    const results = await Promise.all(Array.from({ length: 6 }, () => submitCircle(flooder)));
    expect(results.map((r) => r.status).sort()).toEqual([201, 201, 201, 409, 409, 409]);
  });

  it('needs sign-in and an approved profile', async () => {
    expect((await ctx.http().get('/v1/circles')).status).toBe(401);
    const pending = await signUp(ctx);
    expect((await api(pending).get('/circles')).status).toBe(403);
  });
});

describe('admin review', () => {
  it('approving makes it live for everyone and tells the creator; rejecting keeps the reason for the creator only', async () => {
    const creator = await person('Reviewed');
    const other = await person('Looker');
    const live = await submitCircle(creator).then(created);
    const turnedDown = await submitCircle(creator).then(created);

    const queue = (await adminApi(admin).get('/circles?status=PENDING&limit=100').expect(200)).body;
    const entry = queue.items.find((c: { id: string }) => c.id === live.body.id);
    expect(entry).toMatchObject({ status: 'PENDING', createdBy: { id: creator.id } });

    await adminApi(admin)
      .patch(`/circles/${live.body.id}`)
      .send({ decision: 'approve' })
      .expect(200);
    await adminApi(admin)
      .patch(`/circles/${turnedDown.body.id}`)
      .send({ decision: 'reject', reason: 'Please use a clearer cover picture.' })
      .expect(200);

    const open = (await api(other).get(`/circles/${live.body.id}`).expect(200)).body;
    expect(open).toMatchObject({ status: 'APPROVED', myStatus: 'none', pendingRequests: 0 });
    expect((await api(other).get(`/circles/${turnedDown.body.id}`)).status).toBe(404);
    const creatorView = (await api(creator).get(`/circles/${turnedDown.body.id}`).expect(200)).body;
    expect(creatorView).toMatchObject({
      status: 'REJECTED',
      reviewNote: 'Please use a clearer cover picture.',
    });

    const notes = (await api(creator).get('/notifications').expect(200)).body.items;
    expect(notes.map((n: { type: string }) => n.type)).toEqual(
      expect.arrayContaining(['circle_approved', 'circle_rejected']),
    );

    // Deciding twice is refused; so is deciding a circle that does not exist.
    const twice = await adminApi(admin)
      .patch(`/circles/${live.body.id}`)
      .send({ decision: 'reject' });
    expect(twice.body.error.code).toBe('already_decided');
    expect(
      (await adminApi(admin).patch(`/circles/${randomUUID()}`).send({ decision: 'approve' }))
        .status,
    ).toBe(404);

    const audit = await ctx.prisma.adminAuditLog.findMany({
      where: { entityId: { in: [live.body.id, turnedDown.body.id] } },
    });
    expect(audit.map((a) => a.action).sort()).toEqual(['circle.approve', 'circle.reject']);
  });

  it('lets only admins and moderators in, and can mark a circle as "request to join"', async () => {
    const creator = await person('Gated');
    const res = await submitCircle(creator).then(created);
    expect((await adminApi(support).get('/circles')).status).toBe(403);
    expect(
      (await adminApi(support).patch(`/circles/${res.body.id}`).send({ decision: 'approve' }))
        .status,
    ).toBe(403);
    expect((await ctx.http().get('/v1/admin/circles').set(creator.auth)).status).toBe(401);

    await adminApi(admin)
      .patch(`/circles/${res.body.id}`)
      .send({ decision: 'approve', requiresApproval: true })
      .expect(200);
    expect(
      (await api(creator).get(`/circles/${res.body.id}`).expect(200)).body.requiresApproval,
    ).toBe(true);
  });

  it('archives a live circle, which then disappears for everyone but the audit trail', async () => {
    const creator = await person('Archiver');
    const circle = await liveCircle(creator);
    const member = await person('Member');
    await api(member).post(`/circles/${circle.id}/join`).expect(200);

    await adminApi(admin)
      .post(`/circles/${circle.id}/archive`)
      .send({ reason: 'Spam' })
      .expect(200);
    expect((await api(member).get(`/circles/${circle.id}`)).status).toBe(404);
    expect((await api(member).post(`/circles/${circle.id}/join`)).status).toBe(404);
    const again = await adminApi(admin).post(`/circles/${circle.id}/archive`).send({});
    expect(again.body.error.code).toBe('not_live');
  });
});

describe('discover', () => {
  it('lists your city first, biggest first, then the others, with one stable cursor through both', async () => {
    if (cities.length < 2) return;
    const viewer = await person('Browser', 0);
    const marker = `Disc${randomUUID().slice(0, 4)}`;
    const sizes = [
      { city: 0, extra: 3 },
      { city: 0, extra: 1 },
      { city: 0, extra: 2 },
      { city: 1, extra: 4 },
      { city: 1, extra: 0 },
    ];
    const made: Array<{ id: string; city: number; size: number }> = [];
    for (const [i, s] of sizes.entries()) {
      const owner = await person(`Owner ${i}`, s.city);
      const circle = await liveCircle(owner, { name: `${marker} ${i}` });
      for (let m = 0; m < s.extra; m++) {
        const joiner = await person(`Joiner ${i}-${m}`, s.city);
        await api(joiner).post(`/circles/${circle.id}/join`).expect(200);
      }
      made.push({ id: circle.id, city: s.city, size: 1 + s.extra });
    }

    const expected = [
      ...made.filter((m) => m.city === 0).sort((a, b) => b.size - a.size),
      ...made.filter((m) => m.city === 1).sort((a, b) => b.size - a.size),
    ].map((m) => m.id);

    // Walk the whole list two at a time: no repeats, no gaps, the same order as one big page.
    const walked: string[] = [];
    let cursor: string | undefined;
    for (let guard = 0; guard < 10; guard++) {
      const page = (
        await api(viewer)
          .get(`/circles?q=${marker}&limit=2${cursor ? `&cursor=${cursor}` : ''}`)
          .expect(200)
      ).body;
      walked.push(...page.items.map((c: { id: string }) => c.id));
      if (!page.nextCursor) break;
      cursor = page.nextCursor;
    }
    expect(walked).toEqual(expected);

    const single = (await api(viewer).get(`/circles?q=${marker}&limit=50`).expect(200)).body;
    expect(single.items.map((c: { id: string }) => c.id)).toEqual(expected);
    expect(single.nextCursor).toBeNull();
    expect(single.items[0]).toMatchObject({
      status: 'APPROVED',
      myStatus: 'none',
      city: { id: cities[0]!.id },
    });
  });

  it('lets a search shortcut find circles of that kind', async () => {
    const viewer = await person('Topic Viewer');
    const art = await liveCircle(await person('Art Owner'), { category: 'ARTS_CULTURE' });
    const games = await liveCircle(await person('Game Owner'), { category: 'GAMING' });
    const ids = async (query: string) => {
      const page = (await api(viewer).get(`/circles?limit=50&${query}`).expect(200)).body;
      return page.items.map((c: { id: string }) => c.id) as string[];
    };

    expect(await ids('q=Art&topic=art')).toContain(art.id);
    expect(await ids('q=Art&topic=art')).not.toContain(games.id);
    expect(await ids('q=Board%20games&topic=boardGames')).toContain(games.id);
    expect(await ids('q=Board%20games')).not.toContain(games.id);
  });

  it('filters by category and name, hides circles you are in unless asked, and rejects a made-up cursor', async () => {
    const viewer = await person('Filterer');
    const marker = `Filt${randomUUID().slice(0, 4)}`;
    const sports = await liveCircle(await person('S Owner'), {
      name: `${marker} Run`,
      category: 'SPORTS_FITNESS',
    });
    await liveCircle(await person('G Owner'), { name: `${marker} Play`, category: 'GAMING' });

    const bySport = (
      await api(viewer).get(`/circles?q=${marker}&category=SPORTS_FITNESS`).expect(200)
    ).body;
    expect(bySport.items.map((c: { id: string }) => c.id)).toEqual([sports.id]);

    await api(viewer).post(`/circles/${sports.id}/join`).expect(200);
    const hidden = (await api(viewer).get(`/circles?q=${marker}`).expect(200)).body;
    expect(hidden.items.map((c: { id: string }) => c.id)).not.toContain(sports.id);
    const shown = (await api(viewer).get(`/circles?q=${marker}&includeJoined=true`).expect(200))
      .body;
    expect(shown.items.find((c: { id: string }) => c.id === sports.id)?.myStatus).toBe('member');
    const notShown = (await api(viewer).get(`/circles?q=${marker}&includeJoined=false`).expect(200))
      .body;
    expect(notShown.items.map((c: { id: string }) => c.id)).not.toContain(sports.id);

    expect((await api(viewer).get('/circles?cursor=not-a-cursor')).body.error.code).toBe(
      'invalid_cursor',
    );
    expect((await api(viewer).get('/circles?q=a')).status).toBe(400);
  });

  it('answers a page of circles with a fixed number of queries, however many circles there are', async () => {
    const viewer = await person('Counter');
    const owner = await person('Many Owner');
    for (let i = 0; i < 6; i++) await liveCircle(owner, { name: uniqueName('Many') });

    const small = await ctx.countQueries(() => api(viewer).get('/circles?limit=1').expect(200));
    let size = 0;
    const large = await ctx.countQueries(async () => {
      const page = (await api(viewer).get('/circles?limit=20').expect(200)).body;
      size = page.items.length;
    });
    expect(size).toBeGreaterThan(5);
    // A bigger page may need one more query (the next city group); it never grows with the number of circles.
    expect(large).toBeLessThanOrEqual(small + 1);
  });
});

describe('joining and leaving', () => {
  it('joins an open circle, is idempotent, and keeps the member count right', async () => {
    const owner = await person('Host');
    const circle = await liveCircle(owner);
    const joiner = await person('Joiner');

    const first = await api(joiner).post(`/circles/${circle.id}/join`).expect(200);
    expect(first.body).toEqual({ myStatus: 'member' });
    await api(joiner).post(`/circles/${circle.id}/join`).expect(200);
    expect(await countOf(circle.id)).toBe(2);
    expect((await api(joiner).get(`/circles/${circle.id}`).expect(200)).body).toMatchObject({
      myStatus: 'member',
      memberCount: 2,
      canInvite: true,
    });

    await api(joiner).del(`/circles/${circle.id}/membership`).expect(200);
    await api(joiner).del(`/circles/${circle.id}/membership`).expect(200); // leaving twice is harmless
    expect(await countOf(circle.id)).toBe(1);
    expect((await api(joiner).get(`/circles/${circle.id}`).expect(200)).body.myStatus).toBe('none');

    // Coming back works, and counts once.
    await api(joiner).post(`/circles/${circle.id}/join`).expect(200);
    expect(await countOf(circle.id)).toBe(2);
  });

  it('keeps the count exact when many people (and one person many times) join at once', async () => {
    const owner = await person('Busy Host');
    const circle = await liveCircle(owner);
    const crowd = await Promise.all(Array.from({ length: 8 }, (_, i) => person(`Crowd ${i}`)));

    await Promise.all([
      ...crowd.map((u) => api(u).post(`/circles/${circle.id}/join`)),
      // The same person tapping five times.
      ...Array.from({ length: 5 }, () => api(crowd[0]!).post(`/circles/${circle.id}/join`)),
    ]);
    expect(await activeMembers(circle.id)).toBe(9);
    expect(await countOf(circle.id)).toBe(9);

    await Promise.all(crowd.map((u) => api(u).del(`/circles/${circle.id}/membership`)));
    expect(await countOf(circle.id)).toBe(1);
  });

  it('turns "Join" into a request when the circle asks for approval, and lets the person take it back', async () => {
    const owner = await person('Gatekeeper');
    const circle = await liveCircle(owner, { requiresApproval: true });
    const asker = await person('Asker');

    expect((await api(asker).post(`/circles/${circle.id}/join`).expect(200)).body).toEqual({
      myStatus: 'requested',
    });
    expect(await countOf(circle.id)).toBe(1); // not a member yet
    const notified = (await api(owner).get('/notifications').expect(200)).body.items;
    expect(notified[0].imageUrl).toMatch(/^https?:/);
    expect(notified.some((n: { type: string }) => n.type === 'circle_join_request')).toBe(true);
    // Asking again does not notify the owner a second time.
    await api(asker).post(`/circles/${circle.id}/join`).expect(200);
    const after = (await api(owner).get('/notifications').expect(200)).body.items;
    expect(after.filter((n: { type: string }) => n.type === 'circle_join_request')).toHaveLength(1);

    expect((await api(owner).get(`/circles/${circle.id}`).expect(200)).body.pendingRequests).toBe(
      1,
    );
    expect((await api(asker).get(`/circles/${circle.id}`).expect(200)).body.myStatus).toBe(
      'requested',
    );

    await api(asker).del(`/circles/${circle.id}/membership`).expect(200);
    expect((await api(asker).get(`/circles/${circle.id}`).expect(200)).body.myStatus).toBe('none');
    expect(await countOf(circle.id)).toBe(1);
  });

  it('keeps the owner in, and keeps banned people out', async () => {
    const owner = await person('Staying Owner');
    const circle = await liveCircle(owner);
    const stuck = await api(owner).del(`/circles/${circle.id}/membership`);
    expect(stuck.status).toBe(409);
    expect(stuck.body.error.code).toBe('owner_cannot_leave');
    expect(await countOf(circle.id)).toBe(1);

    const troll = await person('Troll');
    await api(troll).post(`/circles/${circle.id}/join`).expect(200);
    await ctx.prisma.communityMember.update({
      where: { communityId_userId: { communityId: circle.id, userId: troll.id } },
      data: { status: 'BANNED' },
    });
    const refused = await api(troll).post(`/circles/${circle.id}/join`);
    expect(refused.status).toBe(403);
    expect(refused.body.error.code).toBe('banned_from_circle');
    // Leaving does not lift a ban.
    await api(troll).del(`/circles/${circle.id}/membership`).expect(200);
    expect((await api(troll).post(`/circles/${circle.id}/join`)).status).toBe(403);
  });
});

describe('review findings', () => {
  it('does not notify the owner again when someone asks, takes it back and asks again', async () => {
    const owner = await person('Quiet Owner');
    const circle = await liveCircle(owner, { requiresApproval: true });
    const pest = await person('Pest');
    for (let i = 0; i < 3; i++) {
      await api(pest).post(`/circles/${circle.id}/join`).expect(200);
      await api(pest).del(`/circles/${circle.id}/membership`).expect(200);
    }
    const requests = async () =>
      (await api(owner).get('/notifications').expect(200)).body.items.filter(
        (n: { type: string }) => n.type === 'circle_join_request',
      );
    expect(await requests()).toHaveLength(1);

    // A day later it is news again.
    await ctx.prisma.communityMember.update({
      where: { communityId_userId: { communityId: circle.id, userId: pest.id } },
      data: { joinedAt: new Date(Date.now() - 2 * 86_400_000) },
    });
    await api(pest).post(`/circles/${circle.id}/join`).expect(200);
    expect(await requests()).toHaveLength(2);
  });

  it('hides "Run by" between people who blocked each other, in either direction', async () => {
    const owner = await person('Shown Owner');
    const circle = await liveCircle(owner);
    const viewer = await person('Blocking Viewer');
    const blocked = await person('Blocked Viewer');
    const seen = (u: TestUser) =>
      api(u)
        .get(`/circles/${circle.id}`)
        .expect(200)
        .then((r) => r.body.runBy?.id ?? null);

    expect(await seen(viewer)).toBe(owner.id);
    await ctx.prisma.block.create({ data: { blockerId: viewer.id, blockedId: owner.id } });
    await ctx.prisma.block.create({ data: { blockerId: owner.id, blockedId: blocked.id } });
    expect(await seen(viewer)).toBeNull();
    expect(await seen(blocked)).toBeNull();
    expect(await seen(owner)).toBe(owner.id);
  });
});

describe('join requests', () => {
  it('lets only the people who run the circle see and decide requests', async () => {
    const owner = await person('Door Owner');
    const circle = await liveCircle(owner, { requiresApproval: true });
    const yes = await person('Yes Person');
    const no = await person('No Person');
    const nosy = await person('Nosy');
    await api(yes).post(`/circles/${circle.id}/join`).expect(200);
    await api(no).post(`/circles/${circle.id}/join`).expect(200);

    expect((await api(nosy).get(`/circles/${circle.id}/requests`)).status).toBe(403);
    expect(
      (
        await api(nosy)
          .post(`/circles/${circle.id}/requests/${yes.id}`)
          .send({ decision: 'accept' })
      ).status,
    ).toBe(403);

    const waiting = (await api(owner).get(`/circles/${circle.id}/requests`).expect(200)).body;
    expect(waiting.items.map((r: { user: { id: string } }) => r.user.id).sort()).toEqual(
      [yes.id, no.id].sort(),
    );

    const accepted = await api(owner)
      .post(`/circles/${circle.id}/requests/${yes.id}`)
      .send({ decision: 'accept' })
      .expect(200);
    expect(accepted.body).toEqual({ myStatus: 'member' });
    await api(owner)
      .post(`/circles/${circle.id}/requests/${no.id}`)
      .send({ decision: 'decline' })
      .expect(200);

    expect(await countOf(circle.id)).toBe(2);
    expect((await api(yes).get(`/circles/${circle.id}`).expect(200)).body.myStatus).toBe('member');
    expect((await api(no).get(`/circles/${circle.id}`).expect(200)).body.myStatus).toBe('none');
    const types = (await api(yes).get('/notifications').expect(200)).body.items.map(
      (n: { type: string }) => n.type,
    );
    expect(types).toContain('circle_request_accepted');

    // Already answered: a second decision finds nothing to decide.
    const second = await api(owner)
      .post(`/circles/${circle.id}/requests/${yes.id}`)
      .send({ decision: 'decline' });
    expect(second.status).toBe(404);
    expect(await countOf(circle.id)).toBe(2);
  });

  it('counts exactly when an admin accepts the same request twice at the same time', async () => {
    const owner = await person('Double Owner');
    const circle = await liveCircle(owner, { requiresApproval: true });
    const asker = await person('Single Asker');
    await api(asker).post(`/circles/${circle.id}/join`).expect(200);
    await Promise.all([
      api(owner).post(`/circles/${circle.id}/requests/${asker.id}`).send({ decision: 'accept' }),
      api(owner).post(`/circles/${circle.id}/requests/${asker.id}`).send({ decision: 'accept' }),
    ]);
    expect(await countOf(circle.id)).toBe(2);
    expect(await activeMembers(circle.id)).toBe(2);
  });
});

describe('People', () => {
  it('lists members in joining order with person cards, a page at a time, hiding blocked pairs', async () => {
    const owner = await person('Roster Owner');
    const circle = await liveCircle(owner);
    const people: TestUser[] = [];
    for (let i = 0; i < 4; i++) {
      const u = await person(`Roster ${i}`);
      await api(u).post(`/circles/${circle.id}/join`).expect(200);
      people.push(u);
    }
    const viewer = people[0]!;
    const walked: string[] = [];
    let cursor: string | undefined;
    for (let guard = 0; guard < 10; guard++) {
      const page = (
        await api(viewer)
          .get(`/circles/${circle.id}/members?limit=2${cursor ? `&cursor=${cursor}` : ''}`)
          .expect(200)
      ).body;
      walked.push(...page.items.map((m: { user: { id: string } }) => m.user.id));
      expect(page.items[0].user.displayName).toBeTruthy();
      if (!page.nextCursor) break;
      cursor = page.nextCursor;
    }
    expect(walked).toEqual([owner.id, ...people.map((p) => p.id)]);

    const all = (await api(viewer).get(`/circles/${circle.id}/members?limit=50`).expect(200)).body;
    expect(all.items[0]).toMatchObject({ role: 'OWNER' });
    // Only those who run it see who the owner is, when the owner chose not to be named.
    const ownerNamed = (showCreator: boolean) =>
      ctx.prisma.community.update({ where: { id: circle.id }, data: { showCreator } });
    await ownerNamed(false);
    const roles = async (as: TestUser) =>
      (await api(as).get(`/circles/${circle.id}/members?limit=50`).expect(200)).body.items.map(
        (m: { role: string }) => m.role,
      );
    expect(await roles(viewer)).not.toContain('OWNER');
    expect(await roles(owner)).toContain('OWNER');
    await ownerNamed(true);

    // Found by a part of their name; a sign that means something to the database is only a sign.
    const named = async (q: string) =>
      (await api(viewer).get(`/circles/${circle.id}/members?q=${q}`).expect(200)).body.items.map(
        (m: { user: { id: string } }) => m.user.id,
      );
    expect(await named('ROSTER%202')).toEqual([people[2]!.id]);
    expect(await named('_')).toEqual([]);

    // People who blocked each other (either direction) do not see one another here.
    await ctx.prisma.block.create({ data: { blockerId: people[1]!.id, blockedId: viewer.id } });
    await ctx.prisma.block.create({ data: { blockerId: viewer.id, blockedId: people[2]!.id } });
    const filtered = (await api(viewer).get(`/circles/${circle.id}/members?limit=50`).expect(200))
      .body;
    const ids = filtered.items.map((m: { user: { id: string } }) => m.user.id);
    expect(ids).not.toContain(people[1]!.id);
    expect(ids).not.toContain(people[2]!.id);
    expect(ids).toContain(people[3]!.id);
  });
});

describe('running a circle', () => {
  const countOf = async (id: string) =>
    (await ctx.prisma.community.findUniqueOrThrow({ where: { id } })).memberCount;

  it('lets those who run it change what it says, but not its name', async () => {
    const [owner, member] = [await person('Changing Owner'), await person('Plain Member')];
    const circle = await liveCircle(owner);
    await api(member).post(`/circles/${circle.id}/join`).expect(200);
    const coverKey = await uploadCover(owner);
    const { body } = await api(owner)
      .patch(`/circles/${circle.id}`)
      .send({ description: 'New words.', category: 'SOCIAL', coverKey, showCreator: false })
      .expect(200);
    expect(body).toMatchObject({
      name: circle.name,
      description: 'New words.',
      category: 'SOCIAL',
      runBy: null,
    });
    expect(body.coverUrl).toContain(coverKey);

    const change = (who: TestUser, input: object) =>
      api(who).patch(`/circles/${circle.id}`).send(input);
    await change(owner, {}).expect(400);
    await change(owner, { description: 'word '.repeat(46) }).expect(400);
    await change(owner, { skillId: randomUUID() }).expect(400);
    await change(member, { description: 'Mine now.' }).expect(403);
    await api(owner)
      .put(`/circles/${circle.id}/members/${member.id}/role`)
      .send({ role: 'ADMIN' })
      .expect(204);
    await change(member, { description: 'Ours now.' }).expect(200);
    // Whose name is on it is up to the owner.
    expect((await change(member, { showCreator: true }).expect(403)).body.error.code).toBe(
      'not_circle_owner',
    );
  });

  it('lets in whoever is waiting once people may just walk in', async () => {
    const owner = await person('Opening Owner');
    const circle = await liveCircle(owner, { requiresApproval: true });
    const waiting = [await person('Waiting One'), await person('Waiting Two')];
    for (const one of waiting) await api(one).post(`/circles/${circle.id}/join`).expect(200);
    expect(await countOf(circle.id)).toBe(1);
    const { body } = await api(owner)
      .patch(`/circles/${circle.id}`)
      .send({ requiresApproval: false })
      .expect(200);
    expect(body).toMatchObject({ memberCount: 3, pendingRequests: 0, requiresApproval: false });
  });

  it('has helpers, chosen by the owner alone', async () => {
    const owner = await person('Choosing Owner');
    const [helper, other] = [await person('A Helper'), await person('Another Member')];
    const circle = await liveCircle(owner);
    for (const one of [helper, other]) await api(one).post(`/circles/${circle.id}/join`);
    const role = (by: TestUser, of: TestUser, to: string) =>
      api(by).put(`/circles/${circle.id}/members/${of.id}/role`).send({ role: to });
    await role(helper, helper, 'ADMIN').expect(403);
    await role(owner, helper, 'ADMIN').expect(204);
    await role(owner, helper, 'ADMIN').expect(204);
    await role(helper, other, 'ADMIN').expect(403);
    await role(owner, owner, 'MEMBER').expect(404);
    await role(owner, await person('Not There'), 'ADMIN').expect(404);
    const told = await ctx.prisma.notification.count({
      where: { userId: helper.id, type: 'circle_admin' },
    });
    expect(told).toBe(1);
    await role(owner, helper, 'MEMBER').expect(204);
    expect((await api(helper).get(`/circles/${circle.id}`)).body.myStatus).toBe('member');
  });

  it('can put people out, who stay out until they are let back', async () => {
    const owner = await person('Strict Owner');
    const [helper, second, noisy] = [
      await person('First Helper'),
      await person('Second Helper'),
      await person('Noisy Member'),
    ];
    const circle = await liveCircle(owner);
    for (const one of [helper, second, noisy])
      await api(one).post(`/circles/${circle.id}/join`).expect(200);
    for (const one of [helper, second])
      await api(owner)
        .put(`/circles/${circle.id}/members/${one.id}/role`)
        .send({ role: 'ADMIN' })
        .expect(204);
    const out = (by: TestUser, who: TestUser) =>
      api(by).del(`/circles/${circle.id}/members/${who.id}`);
    await out(noisy, helper).expect(403);
    await out(helper, second).expect(404);
    await out(helper, owner).expect(404);
    const twice = await Promise.all([out(helper, noisy), out(owner, noisy)]);
    expect(twice.map((r) => r.status).toSorted()).toEqual([204, 404]);
    expect(await countOf(circle.id)).toBe(3);
    await api(noisy).post(`/circles/${circle.id}/join`).expect(403);

    await api(noisy).get(`/circles/${circle.id}/removed`).expect(403);
    const { body } = await api(helper).get(`/circles/${circle.id}/removed`).expect(200);
    expect(body.items.map((r: { user: { id: string } }) => r.user.id)).toEqual([noisy.id]);
    await api(helper).del(`/circles/${circle.id}/removed/${noisy.id}`).expect(204);
    await api(helper).del(`/circles/${circle.id}/removed/${noisy.id}`).expect(404);
    await api(noisy).post(`/circles/${circle.id}/join`).expect(200);
    expect(await countOf(circle.id)).toBe(4);
  });
});

describe('invites', () => {
  const befriend = (a: TestUser, b: TestUser) =>
    ctx.prisma.connection.create({
      data: { requesterId: a.id, addresseeId: b.id, status: 'ACCEPTED' },
    });

  it('invites connections once each, skipping strangers, members and people already invited', async () => {
    const owner = await person('Inviter');
    const circle = await liveCircle(owner);
    const friend = await person('Friend');
    const insider = await person('Insider');
    const stranger = await person('Stranger');
    await befriend(owner, friend);
    await befriend(insider, owner);
    await api(insider).post(`/circles/${circle.id}/join`).expect(200);

    const list = (await api(owner).get(`/circles/${circle.id}/invitable`).expect(200)).body;
    const stateOf = (id: string) =>
      list.items.find((i: { user: { id: string } }) => i.user.id === id)?.state;
    expect(stateOf(friend.id)).toBe('can_invite');
    expect(stateOf(insider.id)).toBe('member');
    expect(stateOf(stranger.id)).toBeUndefined();

    const sent = await api(owner)
      .post(`/circles/${circle.id}/invites`)
      .send({ userIds: [friend.id, insider.id, stranger.id, owner.id, friend.id] })
      .expect(200);
    expect(sent.body).toEqual({ invited: 1 });
    const again = await api(owner)
      .post(`/circles/${circle.id}/invites`)
      .send({ userIds: [friend.id] })
      .expect(200);
    expect(again.body).toEqual({ invited: 0 });

    const gotIt = (await api(friend).get('/notifications').expect(200)).body.items.filter(
      (n: { type: string }) => n.type === 'circle_invite',
    );
    expect(gotIt).toHaveLength(1);
    expect(gotIt[0].data.route).toBe(`/circles/${circle.id}`);
    const stranger2 = (await api(stranger).get('/notifications').expect(200)).body.items;
    expect(stranger2.some((n: { type: string }) => n.type === 'circle_invite')).toBe(false);

    const after = (await api(owner).get(`/circles/${circle.id}/invitable`).expect(200)).body;
    expect(after.items.find((i: { user: { id: string } }) => i.user.id === friend.id).state).toBe(
      'invited',
    );
  });

  it('is for members only, and validates the list', async () => {
    const owner = await person('Closed Owner');
    const circle = await liveCircle(owner);
    const outsider = await person('Outsider');
    const friend = await person('Outsider Friend');
    await befriend(outsider, friend);

    const refused = await api(outsider)
      .post(`/circles/${circle.id}/invites`)
      .send({ userIds: [friend.id] });
    expect(refused.status).toBe(403);
    expect(refused.body.error.code).toBe('not_a_member');
    expect((await api(outsider).get(`/circles/${circle.id}/invitable`)).status).toBe(403);
    expect(
      (await api(owner).post(`/circles/${circle.id}/invites`).send({ userIds: [] })).status,
    ).toBe(400);
    expect(
      (
        await api(owner)
          .post(`/circles/${circle.id}/invites`)
          .send({ userIds: ['nope'] })
      ).status,
    ).toBe(400);
  });
});
