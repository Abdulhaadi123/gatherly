import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { WebSocket } from 'ws';
import { TokenService } from '../src/modules/auth/token.service.js';
import { ChatGateway } from '../src/modules/chat/chat.gateway.js';
import { seedReferenceData } from '../src/seed/seed.js';
import { type TestContext, createTestContext } from './support/test-app.js';

/**
 * The live side under the load docs/SCALABILITY.md asks about: a thousand phones with the same circle
 * chat open. Everyone hears every message exactly once, and the upkeep stays cheap however many
 * there are. Times are printed, not asserted: they belong to the machine, not to the code.
 */
const PEOPLE = 1000;
const AT_ONCE = 100;
const CLIENT = { ip: '127.0.0.1', userAgent: 'live-load' };

let ctx: TestContext;
let url: string;

beforeAll(async () => {
  ctx = await createTestContext();
  await seedReferenceData(ctx.prisma);
  await ctx.app.listen(0);
  url = `ws://127.0.0.1:${(ctx.app.getHttpServer().address() as AddressInfo).port}/ws`;
}, 60_000);
afterAll(async () => {
  await ctx.close();
});

interface Phone {
  userId: string;
  token: string;
  sessionId: string;
  socket: WebSocket;
  heard: Array<{ type: string }>;
  closedWith: number | null;
}

async function until(done: () => boolean, ms = 60_000): Promise<void> {
  const deadline = Date.now() + ms;
  while (!done()) {
    if (Date.now() > deadline) throw new Error('timed out');
    await new Promise((resolve) => setTimeout(resolve, 25));
  }
}

async function connect(userId: string, conversationId: string): Promise<Phone> {
  const tokens = await ctx.app.get(TokenService).startSession(userId, CLIENT);
  const socket = new WebSocket(url);
  const phone: Phone = {
    userId,
    token: tokens.accessToken,
    sessionId: (await ctx.app.get(TokenService).verifyAccessToken(tokens.accessToken)).sessionId,
    socket,
    heard: [],
    closedWith: null,
  };
  socket.on('message', (data) => phone.heard.push(JSON.parse((data as Buffer).toString('utf8'))));
  socket.on('close', (code) => (phone.closedWith = code));
  await new Promise<void>((resolve, reject) => {
    socket.once('open', () => resolve());
    socket.once('error', reject);
  });
  const got = (type: string) => phone.heard.some((event) => event.type === type);
  socket.send(JSON.stringify({ type: 'auth', token: phone.token }));
  await until(() => got('ready'));
  socket.send(JSON.stringify({ type: 'subscribe', conversationId }));
  await until(() => got('subscribed'));
  return phone;
}

describe('a thousand open connections', () => {
  it('all hear a message once, and signed-out ones are dropped in one sweep', async () => {
    const city = await ctx.prisma.city.findFirstOrThrow({ select: { id: true } });
    const people = await ctx.prisma.user.createManyAndReturn({
      data: Array.from({ length: PEOPLE }, (_, i) => ({
        email: `live-${i}@example.com`,
        displayName: `Live ${i}`,
        status: 'ACTIVE' as const,
        cityId: city.id,
      })),
      select: { id: true },
    });
    const event = await ctx.prisma.event.create({
      data: {
        hostId: people[0]!.id,
        cityId: city.id,
        title: 'A very busy event',
        description: 'Everyone is here.',
        coverKey: 'covers/test.jpg',
        category: 'SOCIAL',
        startsAt: new Date(Date.now() + 86_400_000),
        endsAt: new Date(Date.now() + 90_000_000),
        areaText: 'Cantt',
        venueText: 'Hall',
      },
      select: { id: true },
    });
    await ctx.prisma.registration.createMany({
      data: people.map((p) => ({ eventId: event.id, userId: p.id, status: 'CONFIRMED' as const })),
    });

    const speaker = await ctx.app.get(TokenService).startSession(people[0]!.id, CLIENT);
    const auth = { Authorization: `Bearer ${speaker.accessToken}` };
    const chat = await ctx
      .http()
      .post('/v1/chats/open')
      .set(auth)
      .send({ kind: 'event', refId: event.id });
    const conversationId = chat.body.conversationId as string;
    expect(conversationId, JSON.stringify(chat.body)).toBeTruthy();

    let started = Date.now();
    const phones: Phone[] = [];
    for (let at = 0; at < PEOPLE; at += AT_ONCE)
      phones.push(
        ...(await Promise.all(
          people.slice(at, at + AT_ONCE).map((p) => connect(p.id, conversationId)),
        )),
      );
    const connected = Date.now() - started;

    started = Date.now();
    await ctx
      .http()
      .post(`/v1/chats/${conversationId}/messages`)
      .set(auth)
      .send({ kind: 'TEXT', body: 'Hello everyone' })
      .expect(201);
    const messages = (phone: Phone) => phone.heard.filter((e) => e.type === 'message').length;
    await until(() => phones.every((phone) => messages(phone) > 0));
    const delivered = Date.now() - started;
    expect(phones.every((phone) => messages(phone) === 1)).toBe(true);

    // One person signs out; the next sweep drops that connection and no other.
    const gone = phones[7]!;
    await ctx.app.get(TokenService).revokeSession(gone.sessionId);
    started = Date.now();
    await (ctx.app.get(ChatGateway) as unknown as { beat(): Promise<void> }).beat();
    const swept = Date.now() - started;
    await until(() => gone.closedWith !== null);
    expect(gone.closedWith).toBe(4401);
    expect(phones.filter((phone) => phone.closedWith !== null)).toHaveLength(1);

    console.info(
      `${PEOPLE} connections: connected in ${connected} ms, one message reached all in ${delivered} ms, sweep ${swept} ms`,
    );
    for (const phone of phones) phone.socket.close();
    await until(() => phones.every((phone) => phone.closedWith !== null));
  }, 180_000);
});
