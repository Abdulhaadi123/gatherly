import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { LogPushSender } from '../src/modules/push/push.sender.js';
import { PushService } from '../src/modules/push/push.service.js';
import { CallsService } from '../src/modules/voice/calls.service.js';
import { seedReferenceData } from '../src/seed/seed.js';
import { activeUser, type TestUser } from './support/helpers.js';
import { createTestContext, type TestContext } from './support/test-app.js';

// The configuration is read while the app is imported, so this has to come before the imports.
vi.hoisted(() => {
  process.env.VOICE_PROVIDER = 'demo';
});

let ctx: TestContext;
let cityId: string;

beforeAll(async () => {
  ctx = await createTestContext();
  await seedReferenceData(ctx.prisma);
  cityId = (await ctx.prisma.city.findFirstOrThrow({ where: { isActive: true } })).id;
});
afterAll(() => ctx.close());

const api = (u: TestUser) => ({
  get: (path: string) => ctx.http().get(`/v1${path}`).set(u.auth),
  post: (path: string, body: object = {}) => ctx.http().post(`/v1${path}`).set(u.auth).send(body),
});
async function person(name: string): Promise<TestUser> {
  const user = await activeUser(ctx, name);
  await ctx.prisma.user.update({ where: { id: user.id }, data: { cityId } });
  return user;
}
async function pair(): Promise<[TestUser, TestUser, string]> {
  const [a, b] = [await person('Caller'), await person('Called')];
  await ctx.prisma.connection.create({
    data: { requesterId: a.id, addresseeId: b.id, status: 'ACCEPTED' },
  });
  const { body } = await api(a).post('/chats/open', { kind: 'direct', refId: b.id }).expect(200);
  return [a, b, body.conversationId];
}
const start = async (who: TestUser, chat: string) =>
  (await api(who).post(`/chats/${chat}/call`).expect(200)).body.call as { id: string };
const status = async (who: TestUser, id: string) =>
  (await api(who).get(`/calls/${id}`).expect(200)).body.status;
const lines = async (who: TestUser, chat: string) =>
  (await api(who).get(`/chats/${chat}/messages`).expect(200)).body.items.map(
    (m: { system: { event: string } | null }) => m.system?.event,
  );

describe('calls', () => {
  it('ring, are answered and hung up, and leave a line in the chat', async () => {
    const [a, b, chat] = await pair();
    const token = 'ExponentPushToken[called]';
    await api(b).post('/devices', { platform: 'ios', pushToken: token }).expect(200);
    const { id } = await start(a, chat);
    await ctx.app.get(PushService).flush();
    expect(ctx.app.get(LogPushSender).sent.find((m) => m.to === token)).toMatchObject({
      title: 'Caller',
      data: { route: `/calls/${id}` },
    });
    // Pressing again is the same call, and a stranger knows nothing of it.
    expect((await start(a, chat)).id).toBe(id);
    await api(await person('Nosy'))
      .get(`/calls/${id}`)
      .expect(404);
    expect((await api(b).get(`/calls/${id}`).expect(200)).body).toMatchObject({
      status: 'RINGING',
      isMine: false,
      other: { displayName: 'Caller' },
    });

    expect((await api(b).post(`/calls/${id}/answer`).expect(200)).body).toMatchObject({
      call: { status: 'ACTIVE' },
      audio: null,
    });
    await Promise.all([
      api(a).post(`/calls/${id}/end`).expect(204),
      api(b).post(`/calls/${id}/end`).expect(204),
    ]);
    expect(await status(a, id)).toBe('ENDED');
    expect(await lines(b, chat)).toEqual(['call_ended']);
    expect((await api(b).post(`/calls/${id}/answer`).expect(409)).body.error.code).toBe(
      'call_over',
    );
  });

  it('meet in the middle when both call at once', async () => {
    const [a, b, chat] = await pair();
    const [one, two] = await Promise.all([start(a, chat), start(b, chat)]);
    expect(one.id).toBe(two.id);
    expect(await status(a, one.id)).toBe('ACTIVE');
  });

  it('can be refused, given up or missed', async () => {
    const [a, b, chat] = await pair();
    const refused = await start(a, chat);
    await api(b).post(`/calls/${refused.id}/end`).expect(204);
    expect(await status(a, refused.id)).toBe('DECLINED');
    const givenUp = await start(a, chat);
    await api(a).post(`/calls/${givenUp.id}/end`).expect(204);
    expect(await status(b, givenUp.id)).toBe('MISSED');

    const unheard = await start(a, chat);
    await ctx.prisma.call.update({
      where: { id: unheard.id },
      data: { createdAt: new Date(Date.now() - 60_000) },
    });
    expect(await status(b, unheard.id)).toBe('MISSED');
    await api(b).post(`/calls/${unheard.id}/answer`).expect(409);
    expect(await ctx.app.get(CallsService).run()).toBe(1);
    expect(await lines(b, chat)).toEqual(['call_missed', 'call_missed', 'call_declined']);
    const [row] = (await api(b).get('/chats').expect(200)).body.items;
    expect(row.lastMessage.event).toBe('call_missed');
    // One left open by two dead phones does not stop the next one.
    const dead = await start(a, chat);
    await api(b).post(`/calls/${dead.id}/answer`).expect(200);
    expect((await start(a, chat)).id).not.toBe(dead.id);
  });

  it('are only for friends', async () => {
    const [a, b, chat] = await pair();
    await ctx.prisma.connection.deleteMany({ where: { requesterId: a.id, addresseeId: b.id } });
    expect((await api(a).post(`/chats/${chat}/call`).expect(403)).body.error.code).toBe(
      'cannot_call',
    );
  });
});

describe('pictures that move', () => {
  it('sends a video with its poster, and a GIF only from Giphy', async () => {
    const [a, b, chat] = await pair();
    const upload = async (contentType: string) => {
      const { key } = (
        await api(a).post('/chats/media-upload-url', { contentType, sizeBytes: 5000 }).expect(201)
      ).body;
      ctx.storage.simulateUpload(key, 5000, contentType);
      return key as string;
    };
    const [mediaKey, posterKey] = [await upload('video/mp4'), await upload('image/jpeg')];
    const send = (body: object) => api(a).post(`/chats/${chat}/messages`, body);
    expect(
      (await send({ kind: 'VIDEO', mediaKey, posterKey, durationMs: 9000 }).expect(201)).body,
    ).toMatchObject({
      kind: 'VIDEO',
      durationMs: 9000,
      mediaUrl: expect.any(String),
      posterUrl: expect.any(String),
    });
    await send({ kind: 'VIDEO', mediaKey: posterKey }).expect(400);
    await send({ kind: 'VIDEO', mediaKey, durationMs: 90_000 }).expect(400);

    const gifUrl = 'https://media1.giphy.com/media/abc/200w.gif';
    await send({ kind: 'GIF', gifUrl }).expect(201);
    await send({ kind: 'GIF', gifUrl: 'https://evil.example/a.gif' }).expect(400);
    const newest = (await api(b).get(`/chats/${chat}/messages`)).body.items[0];
    expect(newest).toMatchObject({ kind: 'GIF', mediaUrl: gifUrl });
    // Without a key the app is told not to offer them.
    expect((await api(a).get('/gifs').expect(200)).body).toMatchObject({ available: false });
  });
});

describe('compliments after an event', () => {
  it('are for people who were there; who said it is for Premium', async () => {
    const [host, a, b, absent] = [
      await person('Party Host'),
      await person('Guest A'),
      await person('Guest B'),
      await person('Not There'),
    ];
    const event = await ctx.prisma.event.create({
      data: {
        hostId: host.id,
        cityId,
        title: 'Last night',
        description: 'It was good',
        coverKey: 'covers/test.jpg',
        category: 'SOCIAL',
        startsAt: new Date(Date.now() + 3_600_000),
        endsAt: new Date(Date.now() + 7_200_000),
        areaText: 'Cantt',
        venueText: 'Hall',
        registrations: {
          create: [
            { userId: a.id, status: 'CONFIRMED' },
            { userId: b.id, status: 'CONFIRMED' },
            { userId: absent.id, status: 'CANCELLED' },
          ],
        },
      },
    });
    const path = `/events/${event.id}/compliments`;
    const nice = { userId: b.id, kind: 'KIND' };
    expect((await api(a).post(path, nice).expect(403)).body.error.code).toBe('cannot_compliment');
    await ctx.prisma.event.update({
      where: { id: event.id },
      data: { startsAt: new Date(Date.now() - 7_200_000), endsAt: new Date(Date.now() - 1000) },
    });
    await api(a).post(path, nice).expect(204);
    await api(a).post(path, nice).expect(409);
    await api(a).post(path, { userId: absent.id, kind: 'FUNNY' }).expect(403);
    await api(a).post(path, { userId: a.id, kind: 'FUNNY' }).expect(403);
    await api(absent).get(path).expect(403);
    expect((await api(a).get(path).expect(200)).body.items).toMatchObject([
      { user: { displayName: 'Guest B' }, given: 'KIND' },
    ]);

    const mine = async () => (await api(b).get('/me/compliments').expect(200)).body;
    expect(await mine()).toMatchObject({ seesWho: false, items: [{ kind: 'KIND', from: null }] });
    await ctx.prisma.subscription.create({
      data: {
        userId: b.id,
        plan: 'PREMIUM',
        status: 'ACTIVE',
        store: 'GOOGLE_PLAY',
        storeTransactionId: 'test-premium-compliments',
        startsAt: new Date(),
        expiresAt: new Date(Date.now() + 86_400_000),
      },
    });
    expect(await mine()).toMatchObject({
      seesWho: true,
      items: [{ from: { displayName: 'Guest A' } }],
    });
  });
});
