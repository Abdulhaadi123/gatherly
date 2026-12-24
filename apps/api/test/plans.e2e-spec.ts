import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { PlanReplyMailService } from '../src/modules/plans/plan-reply-mail.service.js';
import { seedReferenceData } from '../src/seed/seed.js';
import { type TestUser, activeUser, signUp } from './support/helpers.js';
import { type TestContext, createTestContext } from './support/test-app.js';

let ctx: TestContext;
let cities: Array<{ id: string }>;
let skills: Array<{ id: string }>;

beforeAll(async () => {
  ctx = await createTestContext();
  await seedReferenceData(ctx.prisma);
  cities = (await ctx.http().get('/v1/cities').expect(200)).body;
  skills = (await ctx.http().get('/v1/skills').expect(200)).body;
});
afterAll(async () => {
  await ctx.close();
});
beforeEach(async () => {
  await ctx.prisma.plan.deleteMany();
});

const api = (u: TestUser) => ({
  get: (path: string) => ctx.http().get(`/v1${path}`).set(u.auth),
  post: (path: string, body: object = {}) => ctx.http().post(`/v1${path}`).set(u.auth).send(body),
  put: (path: string) => ctx.http().put(`/v1${path}`).set(u.auth),
  patch: (path: string, body: object) => ctx.http().patch(`/v1${path}`).set(u.auth).send(body),
  del: (path: string) => ctx.http().delete(`/v1${path}`).set(u.auth),
});

async function person(name: string, cityIndex = 0): Promise<TestUser> {
  const user = await activeUser(ctx, name);
  await ctx.prisma.user.update({ where: { id: user.id }, data: { cityId: cities[cityIndex]!.id } });
  return user;
}

const befriend = (a: TestUser, b: TestUser) =>
  ctx.prisma.connection.create({
    data: { requesterId: a.id, addresseeId: b.id, status: 'ACCEPTED' },
  });

const coffee = {
  kind: 'REGULAR',
  activity: 'coffee',
  title: 'Chai after work',
  friendsOnly: false,
};

async function make(author: TestUser, input: object = {}) {
  const res = await api(author).post('/plans', { ...coffee, ...input });
  expect(res.status, JSON.stringify(res.body)).toBe(201);
  return res.body as { id: string };
}

async function listIds(viewer: TestUser, query = ''): Promise<string[]> {
  const res = await api(viewer).get(`/plans${query}`).expect(200);
  return res.body.items.map((p: { id: string }) => p.id);
}

async function notes(user: TestUser) {
  return (await api(user).get('/notifications').expect(200)).body.items as Array<{
    type: string;
    data: Record<string, string>;
  }>;
}

const dayFromToday = (offset: number) =>
  new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10);

describe('posting a plan', () => {
  it('lives for seven days and shows its author everything they chose', async () => {
    const author = await person('Planner');
    const res = await api(author)
      .post('/plans', {
        ...coffee,
        friendsCount: 2,
        firstTimersWelcome: true,
        day: dayFromToday(3),
        area: 'Cantt',
      })
      .expect(201);
    expect(res.body).toMatchObject({
      kind: 'REGULAR',
      activity: 'coffee',
      title: 'Chai after work',
      friendsCount: 2,
      friendsOnly: false,
      firstTimersWelcome: true,
      day: dayFromToday(3),
      area: 'Cantt',
      status: 'ACTIVE',
      myStatus: 'author',
      joinedCount: 0,
      author: { id: author.id },
    });
    const days = (Date.parse(res.body.expiresAt) - Date.parse(res.body.createdAt)) / 86_400_000;
    expect(days).toBeGreaterThan(6.99);
    expect(days).toBeLessThan(7.01);
  });

  it('is for everybody in the city unless the author keeps it to friends', async () => {
    const author = await person('Default');
    const res = await api(author)
      .post('/plans', { kind: 'REGULAR', activity: 'walk', title: 'Evening walk' })
      .expect(201);
    expect(res.body.friendsOnly).toBe(false);
  });

  it('checks the form: title, activity, "something else", day, friends', async () => {
    const author = await person('Strict');
    const status = async (input: object) =>
      (await api(author).post('/plans', { ...coffee, ...input })).status;
    expect(await status({ title: 'ab' })).toBe(400);
    expect(await status({ title: 'x'.repeat(201) })).toBe(400);
    expect(await status({ activity: 'skydiving' })).toBe(400);
    expect(await status({ activity: 'custom' })).toBe(400);
    expect(await status({ activity: 'custom', activityCustom: 'Kite flying' })).toBe(201);
    expect(await status({ day: dayFromToday(30) })).toBe(400);
    expect(await status({ day: dayFromToday(-5) })).toBe(400);
    expect(await status({ friendsCount: 50 })).toBe(400);
  });

  it('takes a skill exchange with a skill and a mode', async () => {
    const author = await person('Teacher');
    const res = await api(author)
      .post('/plans', {
        kind: 'SKILL_EXCHANGE',
        skillId: skills[0]!.id,
        skillMode: 'TEACH',
        title: 'Camera basics in the park',
      })
      .expect(201);
    expect(res.body).toMatchObject({
      kind: 'SKILL_EXCHANGE',
      activity: null,
      skillMode: 'TEACH',
      skill: { id: skills[0]!.id },
    });
    const unknown = await api(author).post('/plans', {
      kind: 'SKILL_EXCHANGE',
      skillId: randomUUID(),
      skillMode: 'LEARN',
      title: 'Anything',
    });
    expect(unknown.body.error.code).toBe('unknown_skill');
  });

  it('accepts a cover only from the author’s own upload', async () => {
    const author = await person('Cover');
    const other = await person('Other Cover');
    const ticket = (
      await api(author)
        .post('/plans/cover-upload-url', { contentType: 'image/webp', sizeBytes: 4000 })
        .expect(201)
    ).body;
    ctx.storage.simulateUpload(ticket.key, 4000, 'image/webp');
    const stolen = await api(other).post('/plans', { ...coffee, coverKey: ticket.key });
    expect(stolen.body.error.code).toBe('invalid_photo_key');
    const ok = await api(author)
      .post('/plans', { ...coffee, coverKey: ticket.key })
      .expect(201);
    expect(ok.body.coverUrl).toContain('http');
  });

  it('needs a city, sign-in and an approved profile', async () => {
    const homeless = await activeUser(ctx, 'No City');
    expect((await api(homeless).post('/plans', coffee)).body.error.code).toBe('city_required');
    expect((await ctx.http().get('/v1/plans')).status).toBe(401);
    expect((await api(await signUp(ctx)).get('/plans')).status).toBe(403);
  });
});

describe('who sees a plan', () => {
  it('a public plan is for the city; a friends-only plan is for connections and tagged friends', async () => {
    const author = await person('Host');
    const friend = await person('Friend');
    const stranger = await person('Stranger');
    const faraway = await person('Faraway', 1);
    await befriend(friend, author);

    const open = await make(author);
    const closed = await make(author, { friendsOnly: true, title: 'Just us' });

    expect(await listIds(author)).toEqual([closed.id, open.id]);
    expect(await listIds(friend)).toEqual([closed.id, open.id]);
    expect(await listIds(stranger)).toEqual([open.id]);
    expect(await listIds(faraway)).toEqual([]);

    // Opening it directly follows the same rule, and says nothing about why.
    await api(friend).get(`/plans/${closed.id}`).expect(200);
    const hidden = await api(stranger).get(`/plans/${closed.id}`);
    expect(hidden.body.error.code).toBe('plan_not_found');
    expect((await api(stranger).post(`/plans/${closed.id}/join`)).status).toBe(404);
  });

  it('plans of people behind a block, cancelled plans and expired plans are gone', async () => {
    const viewer = await person('Viewer');
    const blocked = await person('Blocked');
    const author = await person('Author');
    await make(blocked);
    await ctx.prisma.block.create({ data: { blockerId: viewer.id, blockedId: blocked.id } });
    const cancelled = await make(author);
    await api(author).del(`/plans/${cancelled.id}`).expect(204);
    const old = await make(author);
    await ctx.prisma.plan.update({
      where: { id: old.id },
      data: { expiresAt: new Date(Date.now() - 1000) },
    });

    expect(await listIds(viewer)).toEqual([]);
    expect((await api(viewer).get(`/plans/${cancelled.id}`)).status).toBe(404);
    expect((await api(viewer).get(`/plans/${old.id}`).expect(200)).body.status).toBe('EXPIRED');
    expect((await api(viewer).post(`/plans/${old.id}/join`)).body.error.code).toBe('plan_over');
  });

  it('takes another picture from its author, and what it says stays', async () => {
    const [author, other] = [await person('Repainting'), await person('Watching')];
    const plan = await make(author);
    const path = `/plans/${plan.id}`;
    const slot = await api(author)
      .post('/plans/cover-upload-url', { contentType: 'image/jpeg', sizeBytes: 1000 })
      .expect(201);
    const coverKey = slot.body.key as string;
    await api(author).patch(path, { coverKey }).expect(400);
    ctx.storage.simulateUpload(coverKey);
    await api(other)
      .patch(path, { coverKey })
      .expect((res) => {
        expect(res.status).toBeGreaterThanOrEqual(400);
      });
    const { body } = await api(author).patch(path, { coverKey }).expect(200);
    expect(body.coverUrl).toContain(coverKey);
    await api(author).patch(path, {}).expect(400);
    await api(author).patch(path, { title: 'Another title' }).expect(400);
  });

  it('takes no more answers once its author closes it, until it is opened again', async () => {
    const [author, early, late] = [
      await person('Closing'),
      await person('In Time'),
      await person('Too Late'),
    ];
    const plan = await make(author, { friendsOnly: false });
    const path = `/plans/${plan.id}`;
    await api(early).post(`${path}/join`).expect(200);
    await api(early).patch(path, { isOpen: false }).expect(404);
    expect((await api(author).patch(path, { isOpen: false }).expect(200)).body.isOpen).toBe(false);

    expect((await api(late).post(`${path}/join`).expect(409)).body.error.code).toBe('plan_closed');
    expect((await api(late).get(path).expect(200)).body).toMatchObject({
      isOpen: false,
      status: 'ACTIVE',
      myStatus: 'none',
    });
    const deck = (await api(late).get('/plans/deck').expect(200)).body.items as { id: string }[];
    expect(deck.map((p) => p.id)).not.toContain(plan.id);
    // Whoever asked in time still stands in line, and can be let in.
    expect((await api(early).post(`${path}/join`).expect(200)).body.myStatus).toBe('requested');
    await api(author).post(`${path}/requests/${early.id}`, { decision: 'accept' }).expect(200);

    await api(author).patch(path, { isOpen: true }).expect(200);
    expect((await api(late).post(`${path}/join`).expect(200)).body.myStatus).toBe('requested');
    await api(author).del(path).expect(204);
    await api(author).patch(path, { isOpen: true }).expect(404);
  });

  it('only the author can cancel', async () => {
    const author = await person('Mine');
    const other = await person('Not Mine');
    const plan = await make(author);
    expect((await api(other).del(`/plans/${plan.id}`)).status).toBe(404);
  });

  it('pages newest first and searches by title', async () => {
    const author = await person('Busy');
    const made: string[] = [];
    for (let i = 0; i < 5; i++) made.push((await make(author, { title: `Meetup ${i}` })).id);
    const padel = await make(author, { title: 'Padel on Friday' });

    const seen: string[] = [];
    let cursor: string | null = null;
    for (let guard = 0; guard < 10; guard++) {
      const page: { items: Array<{ id: string }>; nextCursor: string | null } = (
        await api(author)
          .get(`/plans?limit=2${cursor ? `&cursor=${cursor}` : ''}`)
          .expect(200)
      ).body;
      seen.push(...page.items.map((p) => p.id));
      cursor = page.nextCursor;
      if (!cursor) break;
    }
    expect(seen).toEqual([padel.id, ...made.toReversed()]);
    expect(await listIds(author, '?q=padel')).toEqual([padel.id]);
  });

  it('lets a search shortcut find plans of that kind, not only ones with the word in the title', async () => {
    const author = await person('Topics');
    const chai = await make(author);
    const padel = await make(author, { activity: 'padel', title: 'Friday courts' });
    const drawing = await ctx.prisma.skill.findUniqueOrThrow({ where: { slug: 'drawing' } });
    const sketch = (
      await api(author)
        .post('/plans', {
          kind: 'SKILL_EXCHANGE',
          skillId: drawing.id,
          skillMode: 'TEACH',
          title: 'Sketching together',
          friendsOnly: false,
        })
        .expect(201)
    ).body as { id: string };

    expect(await listIds(author, '?q=Coffee')).toEqual([]);
    expect(await listIds(author, '?q=Coffee&topic=coffee')).toEqual([chai.id]);
    expect(await listIds(author, '?q=Sports&topic=sports')).toEqual([padel.id]);
    expect(await listIds(author, '?q=Art&topic=art')).toEqual([sketch.id]);
    expect(await listIds(author, '?q=Board%20games&topic=boardGames')).toEqual([]);
    expect((await api(author).get('/plans?topic=cooking')).status).toBe(400);
  });

  it('answers a page with the same number of queries whether it has 2 plans or 12', async () => {
    const author = await person('Counter');
    for (let i = 0; i < 2; i++) await make(author);
    const small = await ctx.countQueries(() => api(author).get('/plans').expect(200));
    for (let i = 0; i < 10; i++) await make(author);
    const large = await ctx.countQueries(() => api(author).get('/plans').expect(200));
    expect(large).toBe(small);
  });
});

describe('joining', () => {
  it('asks the author, who lets the person in; only people who are in see the list', async () => {
    const author = await person('Organiser');
    const guest = await person('Guest');
    const onlooker = await person('Onlooker');
    const plan = await make(author);

    expect((await api(guest).post(`/plans/${plan.id}/join`).expect(200)).body).toEqual({
      myStatus: 'requested',
    });
    expect((await api(guest).post(`/plans/${plan.id}/join`).expect(200)).body).toEqual({
      myStatus: 'requested',
    });
    expect((await api(author).get(`/plans/${plan.id}`).expect(200)).body.pendingRequests).toBe(1);
    expect((await api(onlooker).get(`/plans/${plan.id}`).expect(200)).body.pendingRequests).toBe(0);

    const waiting = (await api(author).get(`/plans/${plan.id}/requests`).expect(200)).body;
    expect(waiting.items.map((r: { user: { id: string } }) => r.user.id)).toEqual([guest.id]);
    expect((await api(guest).get(`/plans/${plan.id}/requests`)).body.error.code).toBe(
      'not_plan_author',
    );

    await api(author)
      .post(`/plans/${plan.id}/requests/${guest.id}`, { decision: 'accept' })
      .expect(200);
    const inside = (await api(guest).get(`/plans/${plan.id}`).expect(200)).body;
    expect(inside).toMatchObject({ myStatus: 'joined', joinedCount: 1 });
    expect(inside.participants.map((p: { id: string }) => p.id)).toEqual([guest.id]);
    const outside = (await api(onlooker).get(`/plans/${plan.id}`).expect(200)).body;
    expect(outside).toMatchObject({ joinedCount: 1, participants: [] });
    expect((await notes(guest)).map((n) => n.type)).toContain('plan_request_accepted');
  });

  it('a request can be taken back, and asking again does not notify the author again', async () => {
    const author = await person('Calm');
    const guest = await person('Restless');
    const plan = await make(author);
    for (let i = 0; i < 3; i++) {
      await api(guest).post(`/plans/${plan.id}/join`).expect(200);
      expect((await api(guest).del(`/plans/${plan.id}/participation`).expect(200)).body).toEqual({
        myStatus: 'none',
      });
    }
    expect((await notes(author)).filter((n) => n.type === 'plan_join_request')).toHaveLength(1);
  });

  it('a no from the author stays a no, and is not announced', async () => {
    const author = await person('Picky');
    const guest = await person('Turned Down');
    const plan = await make(author);
    await api(guest).post(`/plans/${plan.id}/join`).expect(200);
    await api(author)
      .post(`/plans/${plan.id}/requests/${guest.id}`, { decision: 'decline' })
      .expect(200);
    expect(await notes(guest)).toEqual([]);
    expect((await api(guest).del(`/plans/${plan.id}/participation`).expect(200)).body).toEqual({
      myStatus: 'declined',
    });
    expect((await api(guest).post(`/plans/${plan.id}/join`).expect(200)).body).toEqual({
      myStatus: 'declined',
    });
    const again = await api(author).post(`/plans/${plan.id}/requests/${guest.id}`, {
      decision: 'accept',
    });
    expect(again.body.error.code).toBe('request_not_found');
  });
});

describe('the deck', () => {
  const deckIds = async (viewer: TestUser, query = '') =>
    (await api(viewer).get(`/plans/deck${query}`).expect(200)).body.items.map(
      (p: { id: string }) => p.id,
    );

  it('offers only plans still waiting for my answer, and brings skipped ones back on request', async () => {
    const viewer = await person('Swiper');
    const author = await person('Deck Host');
    const own = await make(viewer);
    const asked = await make(author);
    const passed = await make(author);
    const open = await make(author);

    await api(viewer).post(`/plans/${asked.id}/join`).expect(200);
    await api(viewer).put(`/plans/${passed.id}/skip`).expect(204);
    await api(viewer).put(`/plans/${passed.id}/skip`).expect(204);
    expect(await deckIds(viewer)).toEqual([open.id]);
    expect(await listIds(viewer)).toEqual([open.id, passed.id, asked.id, own.id]);
    // One person's skip hides nothing from anyone else.
    expect(await deckIds(author)).toEqual([own.id]);

    const hasSkipped = async () =>
      (await api(viewer).get('/plans/deck').expect(200)).body.hasSkipped;
    expect(await hasSkipped()).toBe(true);

    await api(viewer).del('/plans/skips').expect(204);
    expect(await deckIds(viewer)).toEqual([open.id, passed.id]);
    expect(await hasSkipped()).toBe(false);
  });

  it('keeps paging while the cards already seen are swiped away', async () => {
    const viewer = await person('Pager');
    const author = await person('Deck Writer');
    const made: string[] = [];
    for (let i = 0; i < 4; i++) made.unshift((await make(author)).id);
    const first = (await api(viewer).get('/plans/deck?limit=2').expect(200)).body;
    for (const plan of first.items) await api(viewer).put(`/plans/${plan.id}/skip`).expect(204);
    expect(await deckIds(viewer, `?limit=2&cursor=${first.nextCursor}`)).toEqual(made.slice(2));
  });

  it('counts who is interested, and refuses to skip a plan I cannot see', async () => {
    const author = await person('Counted Host');
    const viewer = await person('Counted Guest');
    const other = await person('Counted Other');
    const plan = await make(author);
    await api(viewer).post(`/plans/${plan.id}/join`).expect(200);
    await api(other).post(`/plans/${plan.id}/join`).expect(200);
    await api(author).post(`/plans/${plan.id}/requests/${viewer.id}`, { decision: 'accept' });
    const seen = (await api(author).get(`/plans/${plan.id}`).expect(200)).body;
    expect(seen).toMatchObject({ joinedCount: 1, interestedCount: 2 });

    const hidden = await make(author, { friendsOnly: true });
    expect((await api(viewer).put(`/plans/${hidden.id}/skip`)).status).toBe(404);
  });
});

describe('friends on a plan', () => {
  it('can only tag connections', async () => {
    const author = await person('Tagger');
    const stranger = await person('Not A Friend');
    const res = await api(author).post('/plans', { ...coffee, taggedFriendIds: [stranger.id] });
    expect(res.body.error.code).toBe('can_only_tag_friends');
  });

  it('a tagged friend is asked first, and their name appears only after they accept', async () => {
    const author = await person('With');
    const yes = await person('Says Yes');
    const no = await person('Says No');
    const viewer = await person('Sees');
    await befriend(author, yes);
    await befriend(no, author);
    const plan = await make(author, { taggedFriendIds: [yes.id, no.id] });

    expect((await api(viewer).get(`/plans/${plan.id}`).expect(200)).body.withFriends).toEqual([]);
    expect((await api(yes).get(`/plans/${plan.id}`).expect(200)).body.taggedMe).toBe(true);
    expect((await notes(yes)).map((n) => n.type)).toEqual(['plan_tagged']);

    await api(yes).post(`/plans/${plan.id}/tag`, { decision: 'accept' }).expect(200);
    await api(no).post(`/plans/${plan.id}/tag`, { decision: 'decline' }).expect(200);
    const seen = (await api(viewer).get(`/plans/${plan.id}`).expect(200)).body;
    expect(seen.withFriends.map((p: { id: string }) => p.id)).toEqual([yes.id]);
    expect((await notes(author)).map((n) => n.type)).toEqual(['plan_tag_accepted']);

    // Saying yes puts the friend in the plan: counted once, named once, and in its chat.
    const chat = { kind: 'plan', refId: plan.id };
    const mine = (await api(yes).get(`/plans/${plan.id}`).expect(200)).body;
    expect(mine).toMatchObject({ myStatus: 'joined', joinedCount: 1, participants: [] });
    await api(yes).post('/chats/open', chat).expect(200);
    expect((await api(no).post('/chats/open', chat)).status).toBe(404);

    const twice = await api(yes).post(`/plans/${plan.id}/tag`, { decision: 'decline' });
    expect(twice.body.error.code).toBe('request_not_found');
    const notTagged = await api(viewer).post(`/plans/${plan.id}/tag`, { decision: 'accept' });
    expect(notTagged.status).toBe(404);

    await api(yes).del(`/plans/${plan.id}/participation`).expect(200);
    const left = (await api(viewer).get(`/plans/${plan.id}`).expect(200)).body;
    expect(left).toMatchObject({ withFriends: [], joinedCount: 0 });
    expect((await api(yes).post('/chats/open', chat)).status).toBe(404);
  });

  it('a friends-only plan notifies the author’s connections once each, and nobody else', async () => {
    const author = await person('Announcer');
    const tagged = await person('Tagged Friend');
    const friend = await person('Plain Friend');
    const stranger = await person('Uninvolved');
    await befriend(author, tagged);
    await befriend(friend, author);
    const plan = await make(author, { friendsOnly: true, taggedFriendIds: [tagged.id] });

    expect((await notes(friend)).map((n) => [n.type, n.data.route])).toEqual([
      ['friend_plan', `/plans/${plan.id}`],
    ]);
    expect((await notes(tagged)).map((n) => n.type)).toEqual(['plan_tagged']);
    expect(await notes(stranger)).toEqual([]);
  });
});

describe('plans inside a circle', () => {
  async function circleOf(owner: TestUser, requiresApproval: boolean): Promise<string> {
    const circle = await ctx.prisma.community.create({
      data: {
        name: `Circle ${randomUUID().slice(0, 8)}`,
        description: 'Test circle',
        category: 'SOCIAL',
        coverKey: 'covers/test.jpg',
        status: 'APPROVED',
        requiresApproval,
        cityId: cities[0]!.id,
        createdById: owner.id,
        memberCount: 1,
        members: { create: { userId: owner.id, role: 'OWNER', status: 'ACTIVE' } },
      },
    });
    return circle.id;
  }

  it('are made by members, listed in the circle and kept out of the city list', async () => {
    const owner = await person('Circle Owner');
    const outsider = await person('Outsider');
    const circleId = await circleOf(owner, false);
    const plan = await make(owner, { circleId, friendsOnly: true });

    expect(await listIds(owner)).toEqual([]);
    expect(await listIds(outsider, `?circleId=${circleId}`)).toEqual([plan.id]);
    expect((await api(owner).get(`/plans/${plan.id}`).expect(200)).body).toMatchObject({
      friendsOnly: false,
      circle: { id: circleId },
    });
    const refused = await api(outsider).post('/plans', { ...coffee, circleId });
    expect(refused.body.error.code).toBe('not_a_member');
  });

  it('stay with the members of a circle that asks people to request to join', async () => {
    const owner = await person('Closed Owner');
    const outsider = await person('Peeker');
    const circleId = await circleOf(owner, true);
    const plan = await make(owner, { circleId });
    expect((await api(outsider).get(`/plans?circleId=${circleId}`)).body.error.code).toBe(
      'members_only',
    );
    expect((await api(outsider).get(`/plans/${plan.id}`)).status).toBe(404);
  });
});

describe('talking about a plan', () => {
  const say = (who: TestUser, planId: string, body: string, parentId?: string) =>
    api(who).post(`/plans/${planId}/comments`, { body, parentId });
  const read = async (who: TestUser, planId: string, query = '') =>
    (await api(who).get(`/plans/${planId}/comments${query}`).expect(200)).body.items as Array<{
      id: string;
      body: string;
      replyCount: number;
      author: { id: string } | null;
    }>;
  const countOf = async (who: TestUser, planId: string) =>
    (await api(who).get(`/plans/${planId}`).expect(200)).body.commentCount as number;

  it('a question and its answer are counted and announced once each', async () => {
    const author = await person('Host');
    const guest = await person('Curious');
    const plan = await make(author);

    const question = (await say(guest, plan.id, 'Is there parking?').expect(201)).body;
    await say(author, plan.id, 'Yes, behind the cafe', question.id).expect(201);

    expect(await read(guest, plan.id)).toMatchObject([
      { body: 'Is there parking?', replyCount: 1, author: { id: guest.id } },
    ]);
    expect(await read(guest, plan.id, `?parentId=${question.id}`)).toMatchObject([
      { body: 'Yes, behind the cafe', author: { id: author.id } },
    ]);
    expect(await countOf(guest, plan.id)).toBe(2);
    const about = { route: `/plans/${plan.id}`, name: coffee.title };
    // The first comment is how one asks to join, so that is what the author hears.
    expect(await notes(author)).toMatchObject([
      { type: 'plan_join_request', data: { ...about, person: 'Curious' } },
    ]);
    expect(await notes(guest)).toMatchObject([
      { type: 'plan_reply', data: { ...about, person: 'Host' } },
    ]);
  });

  it('a comment asks to join, once, and only while the plan takes answers', async () => {
    const author = await person('Host');
    const guest = await person('Guest');
    const plan = await make(author);
    const statusOf = async (who: TestUser, planId: string) =>
      (await api(who).get(`/plans/${planId}`).expect(200)).body.myStatus as string;

    await say(guest, plan.id, 'I would love to come').expect(201);
    expect(await statusOf(guest, plan.id)).toBe('requested');
    const asked = (await api(author).get(`/plans/${plan.id}/requests`).expect(200)).body.items;
    expect(asked).toMatchObject([{ user: { id: guest.id } }]);
    // More talk is only talk.
    await say(guest, plan.id, 'What should I bring?').expect(201);
    expect((await notes(author)).map((n) => n.type).toSorted()).toEqual([
      'plan_comment',
      'plan_join_request',
    ]);

    // The author's no stays a no, whatever is written afterwards.
    await api(author)
      .post(`/plans/${plan.id}/requests/${guest.id}`, { decision: 'decline' })
      .expect(200);
    await say(guest, plan.id, 'Are you sure?').expect(201);
    expect(await statusOf(guest, plan.id)).toBe('declined');

    // Not by the author, not from inside a thread, and not once the plan is closed.
    const opener = (await say(author, plan.id, 'Who is in?').expect(201)).body;
    expect(await statusOf(author, plan.id)).toBe('author');
    const talker = await person('Talker');
    await say(talker, plan.id, 'Nice idea', opener.id).expect(201);
    expect(await statusOf(talker, plan.id)).toBe('none');
    await api(author).patch(`/plans/${plan.id}`, { isOpen: false }).expect(200);
    await say(talker, plan.id, 'Too late?').expect(201);
    expect(await statusOf(talker, plan.id)).toBe('none');
  });

  it('nobody can write without their name', async () => {
    const guest = await person('Named');
    const plan = await make(await person('Host'));
    const sent = await api(guest)
      .post(`/plans/${plan.id}/comments`, { body: 'hello', isAnonymous: true })
      .expect(201);
    expect(sent.body).toMatchObject({ isAnonymous: false, author: { id: guest.id } });
  });

  it('is only for those who may see the plan', async () => {
    const author = await person('Private Host');
    const stranger = await person('Stranger');
    const plan = await make(author, { friendsOnly: true });
    const comment = (await say(author, plan.id, 'Bring a jacket').expect(201)).body;
    const at = `/plans/${plan.id}/comments`;
    for (const res of [
      await api(stranger).get(at),
      await say(stranger, plan.id, 'hi'),
      await api(stranger).put(`${at}/${comment.id}/like`),
      await api(stranger).post(`${at}/${comment.id}/report`, { reason: 'spam' }),
    ])
      expect([res.status, res.body.error.code]).toEqual([404, 'plan_not_found']);
  });

  it('a comment cannot be reached through another plan or through a post', async () => {
    const author = await person('Two Plans');
    const guest = await person('Guest');
    const first = await make(author);
    const second = await make(author);
    const comment = (await say(guest, first.id, 'hi').expect(201)).body;
    const post = (await api(author).post('/posts', { body: 'a post' }).expect(201)).body;
    for (const path of [`/plans/${second.id}`, `/posts/${post.id}`]) {
      expect((await api(guest).del(`${path}/comments/${comment.id}`)).status).toBe(404);
      expect((await api(author).put(`${path}/comments/${comment.id}/like`)).status).toBe(404);
      expect(
        (await api(author).post(`${path}/comments`, { body: 'x', parentId: comment.id })).status,
      ).toBe(404);
    }
    expect(await countOf(author, first.id)).toBe(1);
  });

  it('closes when the plan is over, but can still be read', async () => {
    const author = await person('Host');
    const guest = await person('Late');
    const plan = await make(author);
    await say(guest, plan.id, 'in time').expect(201);
    await ctx.prisma.plan.update({
      where: { id: plan.id },
      data: { expiresAt: new Date(Date.now() - 1000) },
    });
    const late = await say(guest, plan.id, 'too late');
    expect([late.status, late.body.error.code]).toEqual([409, 'plan_over']);
    expect(await read(guest, plan.id)).toHaveLength(1);
  });

  it('likes count once, and removing a comment takes its replies with it', async () => {
    const author = await person('Host');
    const guest = await person('Guest');
    const plan = await make(author);
    const comment = (await say(guest, plan.id, 'hi').expect(201)).body;
    await say(author, plan.id, 'hello', comment.id).expect(201);
    const at = `/plans/${plan.id}/comments/${comment.id}`;
    await api(author).put(`${at}/like`).expect(200);
    expect((await api(author).put(`${at}/like`).expect(200)).body).toEqual({
      likeCount: 1,
      likedByMe: true,
    });
    expect((await api(author).del(`${at}/like`).expect(200)).body.likeCount).toBe(0);

    expect((await api(author).del(at)).status).toBe(404);
    await api(guest).del(at).expect(204);
    expect(await read(author, plan.id)).toEqual([]);
    expect(await countOf(author, plan.id)).toBe(0);
  });

  it('is part of what I wrote, until the plan is out of my reach', async () => {
    const author = await person('Host');
    const guest = await person('Writer');
    const plan = await make(author);
    await say(guest, plan.id, 'see you there').expect(201);
    const mine = async () =>
      (await api(guest).get('/posts/comments/mine').expect(200)).body.items as unknown[];
    expect(await mine()).toMatchObject([
      { body: 'see you there', planId: plan.id, postId: null, snippet: coffee.title },
    ]);
    await api(author).del(`/plans/${plan.id}`);
    expect(await mine()).toEqual([]);
  });

  it('the database refuses a comment that belongs to nothing, or to two things', async () => {
    const author = await person('Host');
    const plan = await make(author);
    const post = (await api(author).post('/posts', { body: 'a post' }).expect(201)).body;
    const save = (target: object) =>
      ctx.prisma.comment.create({ data: { authorId: author.id, body: 'x', ...target } });
    await expect(save({})).rejects.toThrow();
    await expect(save({ planId: plan.id, postId: post.id })).rejects.toThrow();
  });
});

describe('reporting a plan', () => {
  it('goes to the moderators’ queue once, and not for your own plan', async () => {
    const author = await person('Dodgy');
    const reporter = await person('Watchful');
    const plan = await make(author);
    await api(reporter).post(`/plans/${plan.id}/report`, { reason: 'scam' }).expect(201);
    expect(
      (await api(reporter).post(`/plans/${plan.id}/report`, { reason: 'scam' })).body.error.code,
    ).toBe('already_reported');
    expect(
      (await api(author).post(`/plans/${plan.id}/report`, { reason: 'spam' })).body.error.code,
    ).toBe('cannot_report_self');
    expect(
      await ctx.prisma.report.count({ where: { targetType: 'PLAN', targetId: plan.id } }),
    ).toBe(1);
  });
});

describe('plan reply emails', () => {
  it('tells the author by email once a day, unless they switched it off', async () => {
    const mailOf = async (who: TestUser) => {
      await ctx.app.get(PlanReplyMailService).flush();
      return ctx.mailer.sent.filter((m) => m.to === who.email && m.subject.includes('your plan'));
    };
    const reachable = async (name: string) => {
      const user = await person(name);
      await ctx.prisma.user.update({
        where: { id: user.id },
        data: { emailVerifiedAt: new Date() },
      });
      return user;
    };
    const author = await reachable('Writer');
    const quiet = await reachable('Quiet');
    await ctx.prisma.userSettings.upsert({
      where: { userId: quiet.id },
      update: { emailPlanReplies: false },
      create: { userId: quiet.id, emailPlanReplies: false },
    });
    const plan = await make(author);
    const other = await make(quiet);
    const first = await person('First Reply');
    const second = await person('Second Reply');

    await api(first).post(`/plans/${plan.id}/join`);
    expect(await mailOf(author)).toHaveLength(1);
    expect((await mailOf(author))[0]!.subject).toContain('First Reply');
    await api(second).post(`/plans/${plan.id}/join`);
    expect(await mailOf(author)).toHaveLength(1);

    await api(first).post(`/plans/${other.id}/join`);
    expect(await mailOf(quiet)).toHaveLength(0);

    // A comment is a reply as well, and shares the one email a day.
    const talked = await make(author, { title: 'Evening walk' });
    await api(first).post(`/plans/${talked.id}/comments`, { body: 'Which park?' }).expect(201);
    await api(second).post(`/plans/${talked.id}/join`);
    const sent = await mailOf(author);
    expect(sent).toHaveLength(2);
    expect(sent[1]!.text).toContain('First Reply');
    expect(sent[1]!.text).toContain('Evening walk');
  });
});

describe('three plans in a week', () => {
  const progress = async (who: TestUser) =>
    (await api(who).get('/plans/progress').expect(200)).body as {
      weekStart: string;
      started: number;
      goal: number;
      earned: boolean;
    };

  it('counts plans, not messages, and gives the badge once', async () => {
    const guest = await person('Starter');
    const [one, two, three, old, own] = [
      await make(await person('One')),
      await make(await person('Two')),
      await make(await person('Three')),
      await make(await person('Old')),
      await make(guest),
    ];
    expect(await progress(guest)).toMatchObject({ started: 0, goal: 3, earned: false });

    await api(guest).post(`/plans/${one.id}/comments`, { body: 'Hi' }).expect(201);
    await api(guest).post(`/plans/${one.id}/comments`, { body: 'Hi again' }).expect(201);
    await api(guest).post(`/plans/${own.id}/comments`, { body: 'My own plan' }).expect(201);
    // Asked last week: it does not count for this one.
    await ctx.prisma.planParticipant.create({
      data: { planId: old.id, userId: guest.id, createdAt: new Date(Date.now() - 8 * 86_400_000) },
    });
    expect(await progress(guest)).toMatchObject({ started: 1, earned: false });

    await api(guest).post(`/plans/${two.id}/join`).expect(200);
    expect(await progress(guest)).toMatchObject({ started: 2, earned: false });
    // Both at once: one badge, one notification.
    await Promise.all([
      api(guest).post(`/plans/${three.id}/join`),
      api(guest).post(`/plans/${three.id}/comments`, { body: 'Me too' }),
    ]);
    expect(await progress(guest)).toMatchObject({ started: 3, earned: true });
    expect((await notes(guest)).filter((n) => n.type === 'badge_social_starter')).toHaveLength(1);
    const seen = (
      await api(await person('Looker'))
        .get(`/users/${guest.id}`)
        .expect(200)
    ).body;
    expect(seen.badges).toEqual(['social_starter']);

    // Taking a request back lowers the count of the week; the badge stays.
    await api(guest).del(`/plans/${two.id}/participation`).expect(200);
    expect(await progress(guest)).toMatchObject({ started: 2, earned: true });
  });

  it('saying yes to a tag is not a start', async () => {
    const author = await person('Tagger');
    const friend = await person('Tagged');
    const plan = await make(author);
    await ctx.prisma.planTaggedFriend.create({
      data: { planId: plan.id, userId: friend.id, status: 'JOINED' },
    });
    await ctx.prisma.planParticipant.create({
      data: { planId: plan.id, userId: friend.id, status: 'JOINED' },
    });
    expect((await progress(friend)).started).toBe(0);
  });
});
