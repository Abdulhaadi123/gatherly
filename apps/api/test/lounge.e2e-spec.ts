import { randomUUID } from 'node:crypto';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { CacheService } from '../src/infrastructure/cache/cache.service.js';
import { LoungeService } from '../src/modules/lounge/lounge.service.js';
import { LogPushSender } from '../src/modules/push/push.sender.js';
import { PushService } from '../src/modules/push/push.service.js';
import { seedReferenceData } from '../src/seed/seed.js';
import {
  activeUser,
  circleOf,
  completeOnboarding,
  createAdmin,
  signUp,
  type TestAdmin,
  type TestUser,
} from './support/helpers.js';
import { listenOn } from './support/live.js';
import { type TestContext, createTestContext } from './support/test-app.js';

let ctx: TestContext;
let cities: Array<{ id: string; name: string }>;
let lounge: LoungeService;
let push: PushService;
let sender: LogPushSender;
let admin: TestAdmin;
let socketUrl: string;

beforeAll(async () => {
  ctx = await createTestContext();
  await seedReferenceData(ctx.prisma);
  cities = (await ctx.http().get('/v1/cities').expect(200)).body;
  lounge = ctx.app.get(LoungeService);
  push = ctx.app.get(PushService);
  sender = ctx.app.get(LogPushSender);
  admin = await createAdmin(ctx, 'SUPER_ADMIN');
  await ctx.app.listen(0);
  const { port } = ctx.app.getHttpServer().address() as AddressInfo;
  socketUrl = `ws://127.0.0.1:${port}/ws`;
});
afterAll(async () => {
  await ctx.close();
});

const api = (u: { auth: Record<string, string> }) => ({
  get: (path: string) => ctx.http().get(`/v1${path}`).set(u.auth),
  post: (path: string, body: object = {}) => ctx.http().post(`/v1${path}`).set(u.auth).send(body),
  put: (path: string, body: object = {}) => ctx.http().put(`/v1${path}`).set(u.auth).send(body),
  patch: (path: string, body: object = {}) => ctx.http().patch(`/v1${path}`).set(u.auth).send(body),
  del: (path: string) => ctx.http().delete(`/v1${path}`).set(u.auth),
});

/** Somebody of a city, in its Lounge. */
async function local(name: string, city = 0): Promise<TestUser> {
  const user = await activeUser(ctx, name);
  await ctx.prisma.user.update({ where: { id: user.id }, data: { cityId: cities[city]!.id } });
  await lounge.keep();
  return user;
}

const loungeOf = (city = 0) =>
  ctx.prisma.community.findFirstOrThrow({ where: { cityId: cities[city]!.id, isLounge: true } });

const membership = async (user: TestUser, communityId: string) =>
  ctx.prisma.communityMember.findUnique({
    where: { communityId_userId: { communityId, userId: user.id } },
  });

const enter = async (user: TestUser, city = 0) =>
  (
    await api(user)
      .post('/chats/open', { kind: 'circle', refId: (await loungeOf(city)).id })
      .expect(200)
  ).body.conversationId as string;

const say = async (user: TestUser, chat: string, body: string, extra: object = {}) =>
  (
    await api(user)
      .post(`/chats/${chat}/messages`, { body, ...extra })
      .expect(201)
  ).body as { id: string };

async function device(user: TestUser) {
  const token = `ExponentPushToken[${randomUUID()}]`;
  await api(user).post('/devices', { platform: 'android', pushToken: token }).expect(200);
  return token;
}
const pushedTo = async (token: string) => {
  await push.flush();
  return sender.sent.filter((m) => m.to === token);
};

describe('who is in the Lounge', () => {
  it('has one per city, with a picture and everybody who was let into the app', async () => {
    const [a, b, elsewhere] = [
      await activeUser(ctx, 'First One'),
      await activeUser(ctx, 'Second One'),
      await activeUser(ctx, 'Other City'),
    ];
    const waiting = await signUp(ctx, { displayName: 'Not Yet' });
    const approvedAt = new Date('2026-03-01T10:00:00Z');
    for (const [user, city] of [
      [a, 0],
      [b, 0],
      [elsewhere, 1],
      [waiting, 0],
    ] as const)
      await ctx.prisma.user.update({
        where: { id: user.id },
        data: { cityId: cities[city]!.id, approvedAt },
      });

    expect(await lounge.keep()).toBe(3);
    const mine = await loungeOf(0);
    expect(mine).toMatchObject({
      name: `${cities[0]!.name} Lounge`,
      status: 'APPROVED',
      memberCount: 2,
      createdById: null,
    });
    expect(ctx.storage.has(mine.coverKey)).toBe(true);
    // They joined when they came to the app: the home page does not say that everybody just joined.
    expect((await membership(a, mine.id))?.joinedAt).toEqual(approvedAt);
    expect(await membership(waiting, mine.id)).toBeNull();
    expect(await membership(elsewhere, mine.id)).toBeNull();
    expect(await ctx.prisma.community.count({ where: { isLounge: true } })).toBe(cities.length);

    // Again: nothing to do, and nothing is counted twice.
    expect(await lounge.keep()).toBe(0);
    expect((await loungeOf(0)).memberCount).toBe(2);
  });

  it('takes people in the moment an admin lets them in, and moves them when they move', async () => {
    const user = await signUp(ctx, { displayName: 'New Here' });
    await completeOnboarding(ctx, user);
    await ctx.prisma.user.update({ where: { id: user.id }, data: { cityId: cities[0]!.id } });
    const before = (await loungeOf(0)).memberCount;
    await api(admin).post(`/admin/users/${user.id}/approve`).expect(200);
    expect(await membership(user, (await loungeOf(0)).id)).toMatchObject({ status: 'ACTIVE' });
    expect((await loungeOf(0)).memberCount).toBe(before + 1);

    const there = (await loungeOf(1)).memberCount;
    await api(user).patch('/me', { cityId: cities[1]!.id }).expect(200);
    expect(await membership(user, (await loungeOf(0)).id)).toBeNull();
    expect((await loungeOf(0)).memberCount).toBe(before);
    expect((await loungeOf(1)).memberCount).toBe(there + 1);
    await api(user).patch('/me', { cityId: cities[0]!.id }).expect(200);
    expect((await loungeOf(0)).memberCount).toBe(before + 1);
    expect((await loungeOf(1)).memberCount).toBe(there);
  });

  it('lets people leave for good, and come back when they want to', async () => {
    const user = await local('Rather Not');
    const { id, memberCount } = await loungeOf();
    const chat = await enter(user);
    const phone = listenOn(socketUrl, user.accessToken);
    await phone.enter(chat);

    await api(user).del(`/circles/${id}/membership`).expect(200);
    expect(await lounge.keep()).toBe(0);
    await lounge.settle(user.id);
    expect(await membership(user, id)).toMatchObject({ status: 'LEFT' });
    expect((await loungeOf()).memberCount).toBe(memberCount - 1);
    await api(user).get(`/chats/${chat}/messages`).expect(404);

    // The open phone hears nothing more either.
    const other = await local('Still Here');
    await say(other, await enter(other), 'who left?');
    await new Promise((r) => setTimeout(r, 100));
    expect(phone.heard.some((m) => m.type === 'message')).toBe(false);
    phone.socket.close();

    await api(user).post(`/circles/${id}/join`).expect(200);
    await api(user).get(`/chats/${chat}/messages`).expect(200);
  });

  it('is for the people of its city: nobody else is shown it, asked in or let in', async () => {
    const [user, afar] = [await local('At Home'), await local('Friend Afar', 1)];
    const near = await local('Friend Near');
    for (const friend of [afar, near])
      await ctx.prisma.connection.create({
        data: { requesterId: user.id, addresseeId: friend.id, status: 'ACCEPTED' },
      });
    const { id, name } = await loungeOf();

    const shown = async (viewer: TestUser, query: string) =>
      (await api(viewer).get(`/circles?q=lounge&${query}`).expect(200)).body.items.map(
        (c: { name: string }) => c.name,
      );
    expect(await shown(user, 'includeJoined=true')).toEqual([name]);
    // Already in it, so it is not suggested.
    expect(await shown(user, '')).toEqual([]);
    expect(await shown(afar, `includeJoined=true&cityId=${cities[0]!.id}`)).toEqual([]);

    await api(near).del(`/circles/${id}/membership`).expect(200);
    const asked = (await api(user).get(`/circles/${id}/invitable`).expect(200)).body.items;
    expect(asked.map((i: { user: { id: string } }) => i.user.id)).toEqual([near.id]);
    const { body } = await api(user)
      .post(`/circles/${id}/invites`, { userIds: [near.id, afar.id] })
      .expect(200);
    expect(body).toEqual({ invited: 1 });
    const refused = await api(afar).post(`/circles/${id}/join`).expect(403);
    expect(refused.body.error.code).toBe('other_city');
  });

  it('stays closed once an admin has closed it', async () => {
    const user = await local('Closed City', 2);
    const { id } = await loungeOf(2);
    const chat = await enter(user, 2);
    const listed = await api(admin).get('/admin/circles?status=APPROVED&limit=100').expect(200);
    expect(listed.body.items.find((c: { id: string }) => c.id === id)).toMatchObject({
      createdBy: null,
    });
    await api(admin).post(`/admin/circles/${id}/archive`, { reason: 'test' }).expect(200);
    await lounge.keep();
    expect(await loungeOf(2)).toMatchObject({ id, status: 'ARCHIVED' });
    await api(user).get(`/chats/${chat}`).expect(404);
    expect((await api(user).get('/chats?tab=circles').expect(200)).body.items).toEqual([]);
  });
});

describe('the chat of the Lounge', () => {
  it('is there for the Lounge only, and only for its people', async () => {
    const [user, stranger] = [await local('Chatty'), await local('From Afar', 1)];
    const { id, name } = await loungeOf();
    const { body } = await api(user).get('/chats?tab=circles').expect(200);
    expect(body.items).toEqual([
      expect.objectContaining({ kind: 'circle', refId: id, title: name }),
    ]);

    const chat = await enter(user);
    expect((await api(user).get(`/chats/${chat}`).expect(200)).body).toMatchObject({
      kind: 'circle',
      refId: id,
      title: name,
      canSend: true,
      isAdmin: false,
      muted: false,
      alerts: false,
      memberCount: (await loungeOf()).memberCount,
    });
    await api(stranger).post('/chats/open', { kind: 'circle', refId: id }).expect(404);
    await api(stranger).get(`/chats/${chat}`).expect(404);

    const [[member], plain] = await circleOf(ctx, cities[0]!.id, 1);
    await api(member!).post('/chats/open', { kind: 'circle', refId: plain }).expect(404);
    expect((await api(user).get(`/circles/${id}`).expect(200)).body).toMatchObject({
      isLounge: true,
      runBy: null,
      canInvite: true,
    });
  });

  it('is heard whole by those who have it open, and by nobody else', async () => {
    const [writer, reader, away] = [
      await local('Writer'),
      await local('Reader'),
      await local('Away'),
    ];
    const chat = await enter(writer);
    const token = await device(away);
    const [open, closed] = [
      listenOn(socketUrl, reader.accessToken),
      listenOn(socketUrl, away.accessToken),
    ];
    await open.enter(chat);
    await closed.signIn();
    await closed.until((m) => m.type === 'ready');

    const sent = await say(writer, chat, 'Anyone for tea?');
    expect(sent).toMatchObject({ isMine: true });
    expect(await open.until((m) => m.type === 'message')).toMatchObject({
      messageId: sent.id,
      message: { body: 'Anyone for tea?', isMine: false, sender: { displayName: 'Writer' } },
    });
    await new Promise((r) => setTimeout(r, 100));
    expect(closed.heard.map((m) => m.type)).toEqual(['ready']);
    expect(await pushedTo(token)).toEqual([]);
    expect((await api(away).get('/chats/unread-count').expect(200)).body.count).toBe(0);

    // Two people react at once: told once, with both.
    await Promise.all(
      [reader, away].map((u) =>
        api(u)
          .put(`/chats/${chat}/messages/${sent.id}/reactions`, { emoji: '👍', on: true })
          .expect(200),
      ),
    );
    expect(await open.until((m) => m.type === 'changed')).toMatchObject({
      message: { reactions: [{ emoji: '👍', count: 2, mine: false }] },
    });
    expect(open.heard.filter((m) => m.type === 'changed')).toHaveLength(1);

    // Nobody is told who is typing.
    open.say({ type: 'typing', conversationId: chat });
    await new Promise((r) => setTimeout(r, 100));
    expect(open.heard.some((m) => m.type === 'typing')).toBe(false);
    open.socket.close();
    closed.socket.close();
  });

  it('keeps people who blocked each other apart, on open phones too', async () => {
    const [writer, reader] = [await local('Blocked One'), await local('Blocker One')];
    const chat = await enter(writer);
    const phone = listenOn(socketUrl, reader.accessToken);
    await phone.enter(chat);
    await api(reader).put(`/users/${writer.id}/block`).expect(204);
    await say(writer, chat, 'you do not see this');
    await api(reader).del(`/users/${writer.id}/block`).expect(204);
    const seen = await say(writer, chat, 'you see this');
    await phone.until((m) => m.messageId === seen.id);
    expect(phone.heard.filter((m) => m.type === 'message')).toHaveLength(1);
    phone.socket.close();
  });

  it('rings only for an answer, unless somebody asks to hear it', async () => {
    const [asker, helper, listener] = [
      await local('Asker'),
      await local('Helper'),
      await local('Listener'),
    ];
    const chat = await enter(asker);
    const [askers, listeners] = [await device(asker), await device(listener)];
    const question = await say(asker, chat, 'Where is good biryani?');
    await say(helper, chat, 'By the old gate', { replyToId: question.id });
    expect(await pushedTo(askers)).toEqual([
      expect.objectContaining({ body: 'Helper: By the old gate' }),
    ]);
    expect(await pushedTo(listeners)).toEqual([]);

    await api(listener).put(`/chats/${chat}/mute`, { hours: null }).expect(204);
    expect((await api(listener).get(`/chats/${chat}`).expect(200)).body.alerts).toBe(true);
    await ctx.app.get(CacheService).del(`chat-ring:${chat}`);
    await say(helper, chat, 'And by the station');
    await say(helper, chat, 'And at mine');
    // Told that people are talking, not of every message.
    expect(await pushedTo(listeners)).toHaveLength(1);
    expect((await api(listener).get('/chats/unread-count').expect(200)).body.count).toBe(1);

    await api(asker).put(`/chats/${chat}/mute`, { hours: 24 }).expect(204);
    await say(helper, chat, 'One more', { replyToId: question.id });
    expect(await pushedTo(askers)).toHaveLength(1);
  });

  it('does not let one person drown the others', async () => {
    const user = await local('Flooder');
    const chat = await enter(user);
    for (let i = 0; i < 10; i++) await say(user, chat, `flood ${i}`);
    const refused = await api(user).post(`/chats/${chat}/messages`, { body: 'more' }).expect(429);
    expect(refused.body.error.code).toBe('slow_down');
  });

  it('costs the same however many people are in it', async () => {
    const user = await local('Counted');
    const chat = await enter(user);
    await say(user, chat, 'warm up');
    const few = await ctx.countQueries(() => say(user, chat, 'few'));
    const { id } = await loungeOf();
    await ctx.prisma.$executeRaw`
      INSERT INTO "users" ("id", "email", "displayName", "status", "cityId", "updatedAt")
      SELECT gen_random_uuid(), 'crowd' || n || '@example.com', 'Crowd ' || n, 'ACTIVE', ${cities[0]!.id}::uuid, now()
      FROM generate_series(1, 2500) n`;
    const before = (await loungeOf()).memberCount;
    expect(await lounge.keep()).toBe(2500);
    expect((await loungeOf()).memberCount).toBe(before + 2500);
    expect(
      await ctx.prisma.communityMember.count({ where: { communityId: id, status: 'ACTIVE' } }),
    ).toBe(before + 2500);
    expect(await ctx.countQueries(() => say(user, chat, 'many'))).toBeLessThanOrEqual(few);
    expect((await api(user).get(`/chats/${chat}/members`).expect(200)).body.items).toHaveLength(
      200,
    );
  });
});

describe('searching a chat', () => {
  const search = async (user: TestUser, chat: string, query: string) =>
    (await api(user).get(`/chats/${chat}/search?${query}`).expect(200)).body as {
      items: Array<{ id: string; body: string }>;
      hasMore: boolean;
    };

  it('finds words, page by page, and leads back to the chat as it was then', async () => {
    const [a, b, blocked] = [await local('Seeker'), await local('Finder'), await local('Hidden')];
    const chat = await enter(a);
    const first = await say(a, chat, 'The Mango shake is 100% real');
    await say(b, chat, 'nothing here');
    const second = await say(b, chat, 'more MANGO please');
    const third = await say(b, chat, 'mango again');
    await say(blocked, chat, 'mango from somebody I blocked');
    await api(a).put(`/users/${blocked.id}/block`).expect(204);
    await api(b).del(`/chats/${chat}/messages/${third.id}`).expect(204);

    const found = await search(a, chat, 'q=mango');
    expect(found.items.map((m) => m.id)).toEqual([second.id, first.id]);
    const page = await search(a, chat, 'q=mango&limit=1');
    expect(page).toMatchObject({ items: [{ id: second.id }], hasMore: true });
    const next = await search(a, chat, `q=mango&limit=1&before=${second.id}`);
    expect(next).toMatchObject({ items: [{ id: first.id }], hasMore: false });
    // Signs that mean something to the database are only signs here.
    expect((await search(a, chat, 'q=0%25%20r')).items.map((m) => m.id)).toEqual([first.id]);
    expect((await search(a, chat, 'q=m_ngo')).items).toEqual([]);
    await api(a).get(`/chats/${chat}/search?q=m`).expect(400);

    const then = await api(a).get(`/chats/${chat}/messages?until=${second.id}&limit=2`).expect(200);
    expect(then.body.items.map((m: { body: string }) => m.body)).toEqual([
      'more MANGO please',
      'nothing here',
    ]);

    // A chat I emptied stays empty.
    await api(a).del(`/chats/${chat}`).expect(204);
    expect((await search(a, chat, 'q=mango')).items).toEqual([]);
  });
});
