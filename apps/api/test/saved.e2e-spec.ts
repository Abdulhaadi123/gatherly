import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { seedReferenceData } from '../src/seed/seed.js';
import { type TestUser, activeUser } from './support/helpers.js';
import { type TestContext, createTestContext } from './support/test-app.js';

let ctx: TestContext;
let cityId: string;

beforeAll(async () => {
  ctx = await createTestContext();
  await seedReferenceData(ctx.prisma);
  cityId = (await ctx.http().get('/v1/cities').expect(200)).body[0].id;
});
afterAll(async () => {
  await ctx.close();
});

const api = (u: TestUser) => ({
  get: (path: string) => ctx.http().get(`/v1${path}`).set(u.auth),
  post: (path: string, body: object = {}) => ctx.http().post(`/v1${path}`).set(u.auth).send(body),
  put: (path: string) => ctx.http().put(`/v1${path}`).set(u.auth),
  del: (path: string) => ctx.http().delete(`/v1${path}`).set(u.auth),
});

async function person(name: string): Promise<TestUser> {
  const user = await activeUser(ctx, name);
  await ctx.prisma.user.update({ where: { id: user.id }, data: { cityId } });
  return user;
}

async function circleOf(owner: TestUser, requiresApproval = false): Promise<string> {
  const circle = await ctx.prisma.community.create({
    data: {
      name: `Circle ${randomUUID().slice(0, 8)}`,
      description: 'Test circle',
      category: 'SOCIAL',
      coverKey: 'covers/test.jpg',
      status: 'APPROVED',
      requiresApproval,
      cityId,
      createdById: owner.id,
      memberCount: 1,
      members: { create: { userId: owner.id, role: 'OWNER', status: 'ACTIVE' } },
    },
  });
  return circle.id;
}

async function planBy(author: TestUser, input: object = {}): Promise<string> {
  const res = await api(author).post('/plans', {
    kind: 'REGULAR',
    activity: 'coffee',
    title: 'Chai',
    friendsOnly: false,
    ...input,
  });
  expect(res.status).toBe(201);
  return res.body.id;
}

async function postBy(author: TestUser, input: object = {}): Promise<string> {
  const res = await api(author).post('/posts', { body: 'Hello', ...input });
  expect(res.status).toBe(201);
  return res.body.id;
}

const ids = (body: { items: Array<{ id: string }> }) => body.items.map((i) => i.id);

describe('saved', () => {
  it('counts my bookmarks, only mine', async () => {
    const me = await person('Counter Person');
    const other = await person('Counted Person');
    expect((await api(me).get('/saved/summary').expect(200)).body).toEqual({ total: 0 });
    await api(me).put(`/saved/person/${other.id}`).expect(200);
    await api(me).put(`/saved/person/${other.id}`).expect(200);
    expect((await api(me).get('/saved/summary').expect(200)).body).toEqual({ total: 1 });
    expect((await api(other).get('/saved/summary').expect(200)).body).toEqual({ total: 0 });
  });

  it('saves and unsaves a circle, a plan and a person, once however often it is tapped', async () => {
    const me = await person('Saver');
    const other = await person('Saved Person');
    const targets = [
      ['circle', await circleOf(other)],
      ['plan', await planBy(other)],
      ['person', other.id],
    ] as const;

    for (const [kind, id] of targets) {
      const path = `/saved/${kind}/${id}`;
      expect((await api(me).get(path).expect(200)).body).toEqual({ saved: false });
      expect((await api(me).put(path).expect(200)).body).toEqual({ saved: true });
      expect((await api(me).put(path).expect(200)).body).toEqual({ saved: true });
      expect((await api(me).get(path).expect(200)).body).toEqual({ saved: true });
    }
    expect(ids((await api(me).get('/saved/circles').expect(200)).body)).toEqual([targets[0][1]]);
    expect(ids((await api(me).get('/saved/plans').expect(200)).body)).toEqual([targets[1][1]]);
    expect(ids((await api(me).get('/saved/people').expect(200)).body)).toEqual([other.id]);
    expect(await ctx.prisma.savedItem.count({ where: { userId: me.id } })).toBe(3);

    for (const [kind, id] of targets) {
      expect((await api(me).del(`/saved/${kind}/${id}`).expect(200)).body).toEqual({
        saved: false,
      });
    }
    expect(await ctx.prisma.savedItem.count({ where: { userId: me.id } })).toBe(0);
  });

  it('refuses to save what the person cannot see', async () => {
    const me = await person('Curious');
    const author = await person('Private Author');
    const friendsOnly = await planBy(author, { friendsOnly: true });
    expect((await api(me).put(`/saved/plan/${friendsOnly}`)).status).toBe(404);
    expect((await api(me).put(`/saved/circle/${randomUUID()}`)).status).toBe(404);
    expect((await api(me).put(`/saved/person/${randomUUID()}`)).status).toBe(404);
    expect((await api(me).put(`/saved/person/${me.id}`)).status).toBe(404);
    expect((await api(me).put(`/saved/nonsense/${author.id}`)).status).toBe(400);
  });

  it('leaves out of the lists what has since become invisible', async () => {
    const me = await person('Keeper');
    const author = await person('Changes');
    const circleId = await circleOf(author);
    const planId = await planBy(author);
    await api(me).put(`/saved/circle/${circleId}`).expect(200);
    await api(me).put(`/saved/plan/${planId}`).expect(200);
    await api(me).put(`/saved/person/${author.id}`).expect(200);

    await ctx.prisma.community.update({ where: { id: circleId }, data: { status: 'ARCHIVED' } });
    await api(author).del(`/plans/${planId}`).expect(204);
    await ctx.prisma.block.create({ data: { blockerId: author.id, blockedId: me.id } });

    for (const kind of ['circles', 'plans', 'people']) {
      expect((await api(me).get(`/saved/${kind}`).expect(200)).body.items).toEqual([]);
    }
  });

  it('is private: another person’s bookmarks do not show up in mine', async () => {
    const a = await person('Alpha');
    const b = await person('Bravo');
    await api(a).put(`/saved/person/${b.id}`).expect(200);
    expect((await api(b).get('/saved/people').expect(200)).body.items).toEqual([]);
  });
});

describe('my content', () => {
  it('lists my posts, including anonymous and circle posts, newest first, without deleted ones', async () => {
    const me = await person('Writer');
    const other = await person('Other Writer');
    const circleId = await circleOf(me);
    const plain = await postBy(me);
    const hidden = await postBy(me, { isAnonymous: true });
    const inCircle = await postBy(me, { circleId });
    const gone = await postBy(me);
    await api(me).del(`/posts/${gone}`).expect(204);
    await postBy(other);

    const first = (await api(me).get('/posts/mine?limit=2').expect(200)).body;
    expect(ids(first)).toEqual([inCircle, hidden]);
    const rest = (await api(me).get(`/posts/mine?limit=2&cursor=${first.nextCursor}`).expect(200))
      .body;
    expect(ids(rest)).toEqual([plain]);
    expect(rest.nextCursor).toBeNull();
  });

  it('lists the plans I made, without cancelled ones', async () => {
    const me = await person('Planner');
    const kept = await planBy(me);
    const dropped = await planBy(me);
    await api(me).del(`/plans/${dropped}`).expect(204);
    expect(ids((await api(me).get('/plans/mine').expect(200)).body)).toEqual([kept]);
  });
});

describe('my activity', () => {
  it('lists posts I liked, most recent like first, without what I can no longer see', async () => {
    const me = await person('Liker');
    const author = await person('Liked Author');
    const owner = await person('Closed Owner');
    const circleId = await circleOf(owner);
    const first = await postBy(author);
    const second = await postBy(author);
    const inCircle = await postBy(owner, { circleId });
    for (const id of [first, inCircle, second]) await api(me).put(`/posts/${id}/like`).expect(200);

    expect(ids((await api(me).get('/posts/liked').expect(200)).body)).toEqual([
      second,
      inCircle,
      first,
    ]);
    await ctx.prisma.community.update({
      where: { id: circleId },
      data: { requiresApproval: true },
    });
    await api(author).del(`/posts/${first}`).expect(204);
    expect(ids((await api(me).get('/posts/liked').expect(200)).body)).toEqual([second]);
  });

  it('lists the plans I asked to join or am in, and drops them when I take it back', async () => {
    const me = await person('Joiner');
    const author = await person('Host');
    const asked = await planBy(author);
    const inside = await planBy(author);
    await api(me).post(`/plans/${asked}/join`).expect(200);
    await api(me).post(`/plans/${inside}/join`).expect(200);
    await api(author)
      .post(`/plans/${inside}/requests/${me.id}`, { decision: 'accept' })
      .expect(200);

    expect(ids((await api(me).get('/plans/joined').expect(200)).body)).toEqual([inside, asked]);
    await api(me).del(`/plans/${asked}/participation`).expect(200);
    expect(ids((await api(me).get('/plans/joined').expect(200)).body)).toEqual([inside]);
  });
});
