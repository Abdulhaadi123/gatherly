import { randomUUID } from 'node:crypto';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { LogPushSender } from '../src/modules/push/push.sender.js';
import { PushService } from '../src/modules/push/push.service.js';
import { seedReferenceData } from '../src/seed/seed.js';
import { PresenceService } from '../src/infrastructure/realtime/presence.service.js';
import { type TestUser, activeUser, createAdmin } from './support/helpers.js';
import { listenOn } from './support/live.js';
import { type TestContext, createTestContext } from './support/test-app.js';

let ctx: TestContext;
let cities: Array<{ id: string }>;
let sender: LogPushSender;
let push: PushService;
let socketUrl: string;

beforeAll(async () => {
  ctx = await createTestContext();
  await seedReferenceData(ctx.prisma);
  cities = (await ctx.http().get('/v1/cities').expect(200)).body;
  sender = ctx.app.get(LogPushSender);
  push = ctx.app.get(PushService);
  await ctx.app.listen(0);
  const { port } = ctx.app.getHttpServer().address() as AddressInfo;
  socketUrl = `ws://127.0.0.1:${port}/ws`;
});
afterAll(async () => {
  await ctx.close();
});

const api = (u: TestUser) => ({
  get: (path: string) => ctx.http().get(`/v1${path}`).set(u.auth),
  post: (path: string, body: object = {}) => ctx.http().post(`/v1${path}`).set(u.auth).send(body),
  put: (path: string, body: object = {}) => ctx.http().put(`/v1${path}`).set(u.auth).send(body),
  patch: (path: string, body: object = {}) => ctx.http().patch(`/v1${path}`).set(u.auth).send(body),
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

async function friends(...names: string[]) {
  const people = await Promise.all(names.map((n) => person(n)));
  for (const other of people.slice(1)) await befriend(people[0]!, other);
  return people;
}

const eventBy = (host: TestUser, seats: { userId: string; status: 'CONFIRMED' | 'REQUESTED' }[]) =>
  ctx.prisma.event.create({
    data: {
      hostId: host.id,
      cityId: cities[0]!.id,
      title: 'Chat night',
      description: 'Talking about things',
      coverKey: 'covers/test.jpg',
      category: 'SOCIAL',
      startsAt: new Date(Date.now() + 86_400_000),
      endsAt: new Date(Date.now() + 90_000_000),
      areaText: 'Cantt',
      venueText: 'Hall',
      registrations: { create: seats },
    },
  });

const open = async (who: TestUser, kind: string, refId: string) =>
  (await api(who).post('/chats/open', { kind, refId }).expect(200)).body.conversationId as string;

const say = async (who: TestUser, chat: string, body: string, extra: object = {}) =>
  (
    await api(who)
      .post(`/chats/${chat}/messages`, { body, ...extra })
      .expect(201)
  ).body as {
    id: string;
    body: string;
  };

const history = async (who: TestUser, chat: string, query = '') =>
  (await api(who).get(`/chats/${chat}/messages${query}`).expect(200)).body.items as Array<{
    id: string;
    body: string;
    kind: string;
    isMine: boolean;
  }>;

const chats = async (who: TestUser, tab = 'people') =>
  (await api(who).get(`/chats?tab=${tab}`).expect(200)).body.items as Array<{
    conversationId: string | null;
    title: string;
    unread: number;
    kind: string;
    refId: string;
  }>;

const unreadChats = async (who: TestUser) =>
  (await api(who).get('/chats/unread-count').expect(200)).body.count as number;

async function device(who: TestUser) {
  const token = `ExponentPushToken[${randomUUID()}]`;
  await api(who).post('/devices', { platform: 'android', pushToken: token }).expect(200);
  return token;
}

const pushedTo = async (token: string) => {
  await push.flush();
  return sender.sent.filter((m) => m.to === token);
};

describe('direct chats', () => {
  it('exist only between connections, once per pair, with read receipts', async () => {
    const [ana, ben] = await friends('Ana Talks', 'Ben Talks');
    const stranger = await person('No Friend');
    expect(
      (await api(ana!).post('/chats/open', { kind: 'direct', refId: stranger.id })).status,
    ).toBe(403);
    const chat = await open(ana!, 'direct', ben!.id);
    expect(await open(ben!, 'direct', ana!.id)).toBe(chat);
    expect((await api(stranger).get(`/chats/${chat}/messages`)).status).toBe(404);

    await say(ana!, chat, 'Chai at five?');
    const second = await say(ana!, chat, 'By the gate');
    expect(await unreadChats(ben!)).toBe(1);
    expect((await chats(ben!))[0]).toMatchObject({ title: 'Ana Talks', unread: 2 });
    expect((await history(ben!, chat)).map((m) => m.body)).toEqual([
      'By the gate',
      'Chai at five?',
    ]);

    await api(ben!).put(`/chats/${chat}/read`, { messageId: second.id }).expect(204);
    expect(await unreadChats(ben!)).toBe(0);
    expect((await chats(ben!))[0]).toMatchObject({ unread: 0 });
    const detail = (await api(ana!).get(`/chats/${chat}`).expect(200)).body;
    expect(detail).toMatchObject({ kind: 'direct', seenMessageId: second.id, canSend: true });

    await api(ben!)
      .put('/me/settings', {})
      .catch(() => undefined);
    await ctx.prisma.userSettings.upsert({
      where: { userId: ben!.id },
      create: { userId: ben!.id, readReceipts: false },
      update: { readReceipts: false },
    });
    expect((await api(ana!).get(`/chats/${chat}`).expect(200)).body.seenMessageId).toBeNull();
  });

  it('shows who is here, unless one of the two hides it', async () => {
    const [a, b] = await friends('Here One', 'Here Two');
    const chat = await open(a!, 'direct', b!.id);
    await say(b!, chat, 'I am here');
    // As their open apps say over the live connection.
    await ctx.app.get(PresenceService).seen([a!.id, b!.id]);
    const seesOther = async (user: TestUser) => {
      const room = (await api(user).get(`/chats/${chat}`).expect(200)).body.activeNow as boolean;
      const [entry] = await chats(user);
      expect(entry).toMatchObject({ conversationId: chat, activeNow: room });
      return room;
    };
    expect([await seesOther(a!), await seesOther(b!)]).toEqual([true, true]);
    await api(a!).patch('/me/settings', { showActiveStatus: false }).expect(200);
    expect([await seesOther(a!), await seesOther(b!)]).toEqual([false, false]);
    await api(a!).patch('/me/settings', { showActiveStatus: true }).expect(200);
    expect([await seesOther(a!), await seesOther(b!)]).toEqual([true, true]);
  });

  it('sends a retried message once, and pages older and newer ones', async () => {
    const [a, b] = await friends('Retry One', 'Retry Two');
    const chat = await open(a!, 'direct', b!.id);
    const clientId = randomUUID();
    const first = await say(a!, chat, 'once', { clientId });
    expect((await say(a!, chat, 'once', { clientId })).id).toBe(first.id);
    // Two tries in flight together are one message as well.
    const rushed = { clientId: randomUUID() };
    const pair = await Promise.all([
      say(a!, chat, 'rushed', rushed),
      say(a!, chat, 'rushed', rushed),
    ]);
    expect(pair[0]!.id).toBe(pair[1]!.id);
    await api(a!).del(`/chats/${chat}/messages/${pair[0]!.id}`).expect(204);
    await ctx.prisma.message.deleteMany({ where: { id: pair[0]!.id } });
    const ids = [first.id];
    for (const text of ['two', 'three', 'four']) ids.push((await say(b!, chat, text)).id);

    const latest = await api(a!).get(`/chats/${chat}/messages?limit=2`).expect(200);
    expect(latest.body.hasMore).toBe(true);
    const older = await history(a!, chat, `?before=${latest.body.items[1].id}`);
    expect(older.map((m) => m.body)).toEqual(['two', 'once']);
    const newer = await history(a!, chat, `?after=${ids[1]}`);
    expect(newer.map((m) => m.body)).toEqual(['four', 'three']);
  });

  it('closes when one blocks the other', async () => {
    const [a, b] = await friends('Blocker Chat', 'Blocked Chat');
    const chat = await open(a!, 'direct', b!.id);
    await say(b!, chat, 'hello');
    await api(a!).put(`/users/${b!.id}/block`).expect(204);
    expect((await api(b!).post(`/chats/${chat}/messages`, { body: 'still?' })).status).toBe(403);
    expect((await api(a!).get(`/chats/${chat}`).expect(200)).body).toMatchObject({
      canSend: false,
      closedReason: 'blocked',
    });
    expect(await history(a!, chat)).toEqual([]);
  });
});

describe('groups', () => {
  it('are made of connections in the same city, and run by their admins', async () => {
    const [owner, one, two] = await friends('Group Owner', 'Group One', 'Group Two');
    const far = await person('Far Friend', 1);
    await befriend(owner!, far);
    const make = (memberIds: string[]) =>
      api(owner!).post('/chats/groups', { title: 'Weekend walkers', memberIds });
    expect((await make([far.id])).body.error.code).toBe('cannot_add_to_group');
    const chat = (await make([one!.id]).expect(201)).body.conversationId as string;
    const notes = (await api(one!).get('/notifications').expect(200)).body.items;
    expect(notes[0]).toMatchObject({ type: 'chat_group_added' });

    expect((await api(one!).post(`/chats/${chat}/members`, { userIds: [two!.id] })).status).toBe(
      403,
    );
    await api(owner!)
      .post(`/chats/${chat}/members`, { userIds: [two!.id] })
      .expect(204);
    await api(owner!).patch(`/chats/${chat}`, { title: 'Sunday walkers' }).expect(204);
    const listed = (await api(two!).get(`/chats/${chat}/members`).expect(200)).body.items;
    expect(listed).toHaveLength(3);
    expect((await history(two!, chat)).map((m) => m.kind)).toEqual(['SYSTEM', 'SYSTEM', 'SYSTEM']);
    // System lines are not "unread".
    expect(await unreadChats(two!)).toBe(0);

    await api(owner!).del(`/chats/${chat}/members/${owner!.id}`).expect(204);
    const after = (await api(one!).get(`/chats/${chat}/members`).expect(200)).body.items;
    expect(after.filter((m: { isAdmin: boolean }) => m.isAdmin)).toHaveLength(1);
    expect((await api(owner!).get(`/chats/${chat}/messages`)).status).toBe(404);
  });
});

describe('event and plan chats', () => {
  it('follow the seat: the host is marked and may tidy up, giving the seat up closes it', async () => {
    const [host, member, outsider] = [
      await person('Event Room Host'),
      await person('Event Room Guest'),
      await person('Event Room Outsider'),
    ];
    const event = await eventBy(host, [{ userId: member.id, status: 'CONFIRMED' }]);
    expect(
      (await api(outsider).post('/chats/open', { kind: 'event', refId: event.id })).status,
    ).toBe(404);
    const [first, second] = await Promise.all([
      open(host, 'event', event.id),
      open(member, 'event', event.id),
    ]);
    expect(first).toBe(second);
    await ctx.prisma.user.update({
      where: { id: host.id },
      data: { approvedAt: new Date(Date.now() - 90 * 86_400_000) },
    });
    await say(host, first, '@all welcome');
    // Whoever runs the event is marked as such beside their messages.
    expect((await history(member, first))[0]).toMatchObject({
      mentionsAll: true,
      senderRole: 'host',
      sender: { isNew: false },
    });
    expect((await chats(member, 'events'))[0]).toMatchObject({ kind: 'event', unread: 1 });
    // Sending means having read what came before, and a guest cannot ping everyone.
    const spam = await say(member, first, '@all look');
    expect((await history(host, first))[0]).toMatchObject({
      id: spam.id,
      mentionsAll: false,
      senderRole: null,
      sender: { isNew: true },
    });
    expect((await chats(member, 'events'))[0]).toMatchObject({ unread: 0 });

    const people = (await api(member).get(`/chats/${first}/members`).expect(200)).body.items;
    expect(people.map((p: { isAdmin: boolean }) => p.isAdmin)).toEqual([true, false]);

    // The host may remove a guest's message.
    await api(host).del(`/chats/${first}/messages/${spam.id}`).expect(204);
    await ctx.prisma.registration.updateMany({
      where: { eventId: event.id, userId: member.id },
      data: { status: 'CANCELLED' },
    });
    expect((await api(member).get(`/chats/${first}/messages`)).status).toBe(404);
    expect(await chats(member, 'events')).toEqual([]);
  });

  it('are for people with a seat, and for people let into a plan', async () => {
    const [host, guest, waiting] = [
      await person('Event Chat Host'),
      await person('Event Chat Guest'),
      await person('Event Chat Waiting'),
    ];
    const event = await eventBy(host, [
      { userId: guest.id, status: 'CONFIRMED' },
      { userId: waiting.id, status: 'REQUESTED' },
    ]);
    expect(
      (await api(waiting).post('/chats/open', { kind: 'event', refId: event.id })).status,
    ).toBe(404);
    const eventChat = await open(guest, 'event', event.id);
    await say(guest, eventChat, 'see you there');
    expect((await chats(host, 'events'))[0]).toMatchObject({ conversationId: eventChat });

    const plan = (
      await api(host)
        .post('/plans', {
          kind: 'REGULAR',
          activity: 'coffee',
          title: 'Chai and talk',
          friendsOnly: false,
        })
        .expect(201)
    ).body;
    await api(guest).post(`/plans/${plan.id}/join`).expect(200);
    expect((await api(guest).post('/chats/open', { kind: 'plan', refId: plan.id })).status).toBe(
      404,
    );
    await api(host)
      .post(`/plans/${plan.id}/requests/${guest.id}`, { decision: 'accept' })
      .expect(200);
    const planChat = await open(host, 'plan', plan.id);
    await say(host, planChat, 'Gate 2 at five');
    // The accepted person sees it in their list without having opened it.
    expect((await chats(guest))[0]).toMatchObject({
      kind: 'plan',
      title: 'Chai and talk',
      unread: 1,
    });
  });
});

describe('what a message can be', () => {
  it('takes pictures, voice notes, polls, replies and reactions', async () => {
    const [a, b] = await friends('Media One', 'Media Two');
    const chat = await open(a!, 'direct', b!.id);
    const upload = async (contentType: string) => {
      const ticket = (
        await api(a!).post('/chats/media-upload-url', { contentType, sizeBytes: 900 }).expect(201)
      ).body;
      ctx.storage.simulateUpload(ticket.key, 900, contentType);
      return ticket.key as string;
    };
    const picture = await say(a!, chat, 'look', {
      kind: 'IMAGE',
      mediaKey: await upload('image/png'),
    });
    const voice = await say(a!, chat, '', {
      kind: 'VOICE',
      mediaKey: await upload('audio/mp4'),
      durationMs: 4000,
    });
    const poll = await say(a!, chat, 'When?', {
      kind: 'POLL',
      poll: { options: ['Friday', 'Sunday'] },
    });
    expect(
      (await api(a!).post(`/chats/${chat}/messages`, { kind: 'VOICE', mediaKey: 'users/x/y.m4a' }))
        .status,
    ).toBe(400);

    const reply = await say(b!, chat, 'nice', { replyToId: picture.id });
    const listed = await history(b!, chat);
    expect(listed.find((m) => m.id === reply.id)).toMatchObject({
      replyTo: { id: picture.id, text: 'look', senderName: 'Media One' },
    });
    expect(listed.find((m) => m.id === voice.id)).toMatchObject({ durationMs: 4000 });

    const react = (on: boolean) =>
      api(b!).put(`/chats/${chat}/messages/${picture.id}/reactions`, { emoji: '❤️', on });
    await react(true).expect(200);
    expect((await react(true).expect(200)).body.reactions).toEqual([
      { emoji: '❤️', count: 1, mine: true },
    ]);
    expect((await react(false).expect(200)).body.reactions).toEqual([]);

    const options = (await api(b!).get(`/chats/${chat}/messages/${poll.id}`).expect(200)).body.poll
      .options;
    const voted = await api(b!)
      .put(`/chats/${chat}/messages/${poll.id}/vote`, { optionIds: [options[1].id] })
      .expect(200);
    expect(voted.body.poll).toMatchObject({ totalVotes: 1 });
    expect((await api(b!).del(`/chats/${chat}/messages/${picture.id}`)).status).toBe(404);
    await api(a!).del(`/chats/${chat}/messages/${picture.id}`).expect(204);
    expect((await api(b!).get(`/chats/${chat}/messages/${picture.id}`)).body).toMatchObject({
      deleted: true,
      body: '',
      mediaUrl: null,
    });
  });

  it('can be reported and removed by a moderator', async () => {
    const [a, b] = await friends('Rude One', 'Upset One');
    const chat = await open(a!, 'direct', b!.id);
    const rude = await say(a!, chat, 'something rude');
    await api(b!)
      .post(`/chats/${chat}/messages/${rude.id}/report`, { reason: 'harassment' })
      .expect(201);
    const moderator = await createAdmin(ctx, 'MODERATOR');
    const report = await ctx.prisma.report.findFirstOrThrow({ where: { targetId: rude.id } });
    await ctx
      .http()
      .post(`/v1/admin/reports/${report.id}/take-down`)
      .set(moderator.auth)
      .send({ resolution: 'abusive' })
      .expect(200);
    expect((await history(b!, chat))[0]).toMatchObject({ deleted: true });
  });
});

describe('deleting a chat for myself', () => {
  it('empties it for me until somebody writes, and leaves it alone for the other', async () => {
    const [a, b] = await friends('Cleaner', 'Keeper');
    const chat = await open(a!, 'direct', b!.id);
    await say(a!, chat, 'before');
    await say(b!, chat, 'also before');
    const listed = async (user: TestUser) =>
      (await api(user).get('/chats?tab=people').expect(200)).body.items.find(
        (row: { conversationId: string }) => row.conversationId === chat,
      );

    await api(a!).del(`/chats/${chat}`).expect(204);
    expect(await listed(a!)).toBeUndefined();
    expect(await history(a!, chat)).toEqual([]);
    expect((await api(a!).get('/chats/unread-count').expect(200)).body.count).toBe(0);
    expect(await listed(b!)).toMatchObject({ lastMessage: { text: 'also before' } });
    expect(await history(b!, chat)).toHaveLength(2);

    await say(b!, chat, 'after');
    expect(await listed(a!)).toMatchObject({ unread: 1, lastMessage: { text: 'after' } });
    expect((await history(a!, chat)).map((m: { body: string }) => m.body)).toEqual(['after']);

    // Somebody else's chat is not mine to delete.
    const stranger = await person('Stranger');
    await api(stranger).del(`/chats/${chat}`).expect(404);
  });
});

describe('push notifications', () => {
  it('reach the other person unless they muted the chat or switched messages off', async () => {
    const [a, b] = await friends('Pusher', 'Pushed');
    const token = await device(b!);
    const chat = await open(a!, 'direct', b!.id);
    await say(a!, chat, 'first');
    expect(await pushedTo(token)).toEqual([
      expect.objectContaining({
        title: 'Pusher',
        body: 'first',
        data: { route: `/chats/${chat}` },
      }),
    ]);

    await api(b!).put(`/chats/${chat}/mute`, { hours: 8 }).expect(204);
    await say(a!, chat, 'muted');
    expect(await pushedTo(token)).toHaveLength(1);
    await api(b!).put(`/chats/${chat}/mute`, { hours: null }).expect(204);
    await ctx.prisma.userSettings.upsert({
      where: { userId: b!.id },
      create: { userId: b!.id, pushMessages: false },
      update: { pushMessages: false },
    });
    await say(a!, chat, 'switched off');
    expect(await pushedTo(token)).toHaveLength(1);
  });

  it('also carry other notifications, in the person’s language', async () => {
    const [a, b] = await friends('Inviter Push', 'Invited Push');
    await ctx.prisma.user.update({ where: { id: b!.id }, data: { language: 'ar' } });
    const token = await device(b!);
    await api(a!)
      .post('/chats/groups', { title: 'Lovely group', memberIds: [b!.id] })
      .expect(201);
    const [sent] = await pushedTo(token);
    expect(sent?.body).toContain('Lovely group');
    expect(sent?.body).toContain('أضافك');
  });
});

describe('the list', () => {
  it('costs the same number of queries for two chats or six', async () => {
    const [me, ...others] = await friends('Lister', 'L1', 'L2', 'L3', 'L4', 'L5', 'L6');
    const start = async (other: TestUser) => {
      const chat = await open(me!, 'direct', other.id);
      await say(other, chat, 'hi');
    };
    for (const other of others.slice(0, 2)) await start(other);
    await chats(me!);
    const small = await ctx.countQueries(() => chats(me!));
    for (const other of others.slice(2)) await start(other);
    expect(await chats(me!)).toHaveLength(6);
    expect(await ctx.countQueries(() => chats(me!))).toBe(small);
  });
});

const listen = (token: string) => listenOn(socketUrl, token);

describe('live updates', () => {
  it('turns away a bad token', async () => {
    const stranger = listen('not-a-token');
    await stranger.signIn();
    for (let i = 0; i < 100 && stranger.closed() === null; i++)
      await new Promise((r) => setTimeout(r, 20));
    expect(stranger.closed()).toBe(4401);
  });

  it('signals new messages and typing to people who have the chat open', async () => {
    const [a, b] = await friends('Live One', 'Live Two');
    const outsider = await person('Live Outsider');
    const chat = await open(a!, 'direct', b!.id);
    const hearB = listen(b!.accessToken);
    const hearA = listen(a!.accessToken);
    const spy = listen(outsider.accessToken);
    await Promise.all([hearA.signIn(), hearB.signIn(), spy.signIn()]);
    await Promise.all([hearA, hearB, spy].map((s) => s.until((m) => m.type === 'ready')));
    for (const s of [hearA, hearB, spy]) s.say({ type: 'subscribe', conversationId: chat });
    await hearA.until((m) => m.type === 'subscribed');
    await hearB.until((m) => m.type === 'subscribed');

    hearA.say({ type: 'typing', conversationId: chat });
    expect(await hearB.until((m) => m.type === 'typing')).toMatchObject({ name: 'Live One' });
    const sent = await say(a!, chat, 'are you there?');
    expect(await hearB.until((m) => m.type === 'message')).toMatchObject({
      messageId: sent.id,
      // Whole, and not as anybody in particular sees it.
      message: { id: sent.id, body: 'are you there?', isMine: false },
    });
    await hearB.until((m) => m.type === 'inbox');
    expect(spy.heard.map((m) => m.type)).toEqual(['ready']);
    expect(hearA.heard.some((m) => m.type === 'typing')).toBe(false);
    for (const s of [hearA, hearB, spy]) s.socket.close();
  });

  it('says that there is a new notification, so that no phone has to keep asking', async () => {
    const [asker, asked] = await Promise.all([person('Live Asker'), person('Live Asked')]);
    const phone = listen(asked.accessToken);
    await phone.signIn();
    await phone.until((m) => m.type === 'ready');
    await api(asker).post('/connections', { userId: asked.id }).expect(201);
    await phone.until((m) => m.type === 'notice');
    expect((await api(asked).get('/notifications/unread-count').expect(200)).body.count).toBe(1);
    phone.socket.close();
  });
});
