import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { seedReferenceData } from '../src/seed/seed.js';
import { type TestUser, activeUser } from './support/helpers.js';
import { type TestContext, createTestContext } from './support/test-app.js';

/** What hangs from somebody's profile: their plans, posts and comments, as another person sees them. */
let ctx: TestContext;
let cityId: string;
let author: TestUser;
let viewer: TestUser;

beforeAll(async () => {
  ctx = await createTestContext();
  await seedReferenceData(ctx.prisma);
  cityId = (await ctx.prisma.city.findFirstOrThrow()).id;
  [author, viewer] = [await person('Busy Author'), await person('Curious Viewer')];
});
afterAll(async () => {
  await ctx.close();
});

async function person(name: string): Promise<TestUser> {
  const user = await activeUser(ctx, name);
  await ctx.prisma.user.update({ where: { id: user.id }, data: { cityId } });
  return user;
}
const get = (who: TestUser, path: string) => ctx.http().get(`/v1${path}`).set(who.auth);
async function make(who: TestUser, path: string, body: object): Promise<string> {
  const res = await ctx.http().post(`/v1${path}`).set(who.auth).send(body);
  expect(res.status, JSON.stringify(res.body)).toBe(201);
  return res.body.id as string;
}
async function idsOf(what: 'plans' | 'posts' | 'comments', who = viewer): Promise<string[]> {
  const res = await get(who, `/users/${author.id}/${what}`).expect(200);
  return res.body.items.map((x: { id: string }) => x.id);
}
const walk = { kind: 'REGULAR', activity: 'walk', friendsOnly: false };
/** A circle of the author's that the viewer is not in and cannot read. */
const closedCircle = async () =>
  (
    await ctx.prisma.community.create({
      data: {
        name: `Closed ${randomUUID().slice(0, 8)}`,
        description: 'Members only',
        category: 'SOCIAL',
        coverKey: 'covers/test.jpg',
        status: 'APPROVED',
        requiresApproval: true,
        cityId,
        createdById: author.id,
        memberCount: 1,
        members: { create: { userId: author.id, role: 'OWNER', status: 'ACTIVE' } },
      },
    })
  ).id;

describe('posts and comments of someone else', () => {
  it('shows what they wrote under their own name, and never what they wrote anonymously', async () => {
    const named = await make(author, '/posts', { body: 'Signed by me' });
    await make(author, '/posts', { body: 'Nobody knows', isAnonymous: true });
    const inside = await make(author, '/posts', {
      body: 'For members',
      circleId: await closedCircle(),
    });
    expect(await idsOf('posts')).toEqual([named]);
    // Looking at it themselves they see the same list, with what only members may read.
    expect(await idsOf('posts', author)).toEqual([inside, named]);

    const target = await make(viewer, '/posts', { body: 'What do you think?' });
    const said = await make(author, `/posts/${target}/comments`, { body: 'I like it' });
    const hinted = await make(author, `/posts/${target}/comments`, {
      body: 'I do not',
      isAnonymous: true,
    });
    await make(author, `/posts/${inside}/comments`, { body: 'Between us' });
    expect(await idsOf('comments')).toEqual([said]);
    expect(JSON.stringify((await get(viewer, `/users/${author.id}/comments`)).body)).not.toContain(
      hinted,
    );
  });

  it('pages without repeating or losing anything', async () => {
    for (const body of ['one', 'two', 'three']) await make(author, '/posts', { body });
    const all = await idsOf('posts');
    const first = (await get(viewer, `/users/${author.id}/posts?limit=2`).expect(200)).body;
    const next = (
      await get(viewer, `/users/${author.id}/posts?limit=2&cursor=${first.nextCursor}`).expect(200)
    ).body;
    expect([...first.items, ...next.items].map((p: { id: string }) => p.id)).toEqual(all);
    expect(next.nextCursor).toBeNull();
  });
});

describe('plans of someone else', () => {
  it('shows the ones I may see', async () => {
    const open = await make(author, '/plans', { ...walk, title: 'Tea by the river' });
    await make(author, '/plans', { ...walk, title: 'Only for friends', friendsOnly: true });
    const gone = await make(author, '/plans', { ...walk, title: 'Called off' });
    await ctx.prisma.plan.update({ where: { id: gone }, data: { status: 'CANCELLED' } });
    expect(await idsOf('plans')).toEqual([open]);
  });
});

describe('who may look', () => {
  it.each(['plans', 'posts', 'comments'])('hides the %s of someone I blocked', async (what) => {
    const other = await person('Blocking Person');
    await ctx.prisma.block.create({ data: { blockerId: author.id, blockedId: other.id } });
    await get(other, `/users/${author.id}/${what}`).expect(404);
    await get(viewer, `/users/${randomUUID()}/${what}`).expect(404);
    await get(viewer, `/users/${author.id}/${what}`).expect(200);
  });
});

describe('my own numbers', () => {
  it('count what is over, joined, connected and shared', async () => {
    const [me, friend] = [await person('Counting Person'), await person('Their Friend')];
    expect((await get(me, '/me/activity').expect(200)).body).toEqual({
      events: 0,
      circles: 0,
      people: 0,
      photos: 0,
      closest: null,
    });
    const event = (days: number) =>
      ctx.prisma.event.create({
        data: {
          title: `In ${days} days`,
          description: 'A walk',
          hostId: friend.id,
          cityId,
          category: 'SPORTS',
          status: 'PUBLISHED',
          startsAt: new Date(Date.now() + days * 86_400_000),
          endsAt: new Date(Date.now() + days * 86_400_000 + 3_600_000),
          areaText: 'Old Town',
          venueText: 'The gate',
          coverKey: 'events/walk.jpg',
          capacity: 10,
          ticketTypes: { create: { name: 'Seat', quantity: 10, priceMinor: 0 } },
        },
        select: { id: true, ticketTypes: { select: { id: true } } },
      });
    for (const days of [-3, 3]) {
      const { id, ticketTypes } = await event(days);
      await ctx.prisma.registration.create({
        data: {
          eventId: id,
          userId: me.id,
          ticketTypeId: ticketTypes[0]!.id,
          status: 'CONFIRMED',
        },
      });
      if (days < 0)
        await ctx.prisma.post.create({
          data: { authorId: me.id, cityId, body: '', linkedEventId: id },
        });
    }
    await ctx.prisma.connection.create({
      data: { requesterId: friend.id, addresseeId: me.id, status: 'ACCEPTED' },
    });
    const chat = await ctx
      .http()
      .post('/v1/chats/open')
      .set(me.auth)
      .send({ kind: 'direct', refId: friend.id })
      .expect(200);
    for (const who of [me, friend])
      await make(who, `/chats/${chat.body.conversationId}/messages`, { body: 'Salam' });
    expect((await get(me, '/me/activity').expect(200)).body).toEqual({
      events: 1,
      circles: 0,
      people: 1,
      photos: 1,
      closest: { user: expect.objectContaining({ id: friend.id }), messages: 2 },
    });
    await ctx.prisma.block.create({ data: { blockerId: friend.id, blockedId: me.id } });
    expect((await get(me, '/me/activity').expect(200)).body.closest).toBeNull();
  });
});
