import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { GamesNightService } from '../src/modules/events/games-night.service.js';
import { SeatQueueService } from '../src/modules/events/seat-queue.service.js';
import { LoungeService } from '../src/modules/lounge/lounge.service.js';
import { seedReferenceData } from '../src/seed/seed.js';
import { activeUser, createAdmin, type TestUser } from './support/helpers.js';
import { type TestContext, createTestContext } from './support/test-app.js';

let ctx: TestContext;
let nights: GamesNightService;
let queue: SeatQueueService;
let member: TestUser;
let friend: TestUser;
let cityId: string;

const HOUR = 3_600_000;
const hostless = () =>
  ctx.prisma.event.findMany({
    where: { cityId, isHostless: true },
    orderBy: { startsAt: 'asc' },
  });
const get = (user: TestUser, path: string) => ctx.http().get(`/v1${path}`).set(user.auth);
const post = (user: TestUser, path: string, body: object = {}) =>
  ctx.http().post(`/v1${path}`).set(user.auth).send(body);

beforeAll(async () => {
  ctx = await createTestContext();
  await seedReferenceData(ctx.prisma);
  nights = ctx.app.get(GamesNightService);
  queue = ctx.app.get(SeatQueueService);
  member = await activeUser(ctx, 'Mina');
  friend = await activeUser(ctx, 'Farid');
  cityId = (await ctx.prisma.city.findFirstOrThrow({ where: { name: 'Multan' } })).id;
  await ctx.prisma.user.updateMany({ data: { cityId } });
  await ctx.app.get(LoungeService).keep();
});
afterAll(async () => {
  await ctx.close();
});

describe('the weekly games night', () => {
  it('is put up once in a city with enough people, on a Thursday evening with time to see it', async () => {
    expect(await nights.plan(new Date(), 1000)).toBe(0);

    // Two servers at once.
    const made = await Promise.all([nights.plan(new Date(), 1), nights.plan(new Date(), 1)]);
    expect(made[0] + made[1]).toBe(1);
    expect(await nights.plan(new Date(), 1)).toBe(0);

    const [night, ...more] = await hostless();
    expect(more).toEqual([]);
    expect(night!.startsAt.getTime()).toBeGreaterThan(Date.now() + 47 * HOUR);
    expect(night!.startsAt.getTime()).toBeLessThan(Date.now() + 10 * 24 * HOUR);
    const there = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Karachi',
      weekday: 'long',
      hour: '2-digit',
      minute: '2-digit',
    }).format(night!.startsAt);
    expect(there).toContain('Thursday');
    expect(there).toContain('18:00');
  });

  it('has no host, lets people in by itself, and opens its chat to them', async () => {
    const [night] = await hostless();
    const page = await get(member, `/events/${night!.id}`).expect(200);
    expect(page.body).toMatchObject({
      host: null,
      isHostless: true,
      isPaid: false,
      capacity: 30,
      requiresApproval: true,
      skill: { name: 'Board games' },
    });
    expect(page.body.venue).toBeNull();
    const listed = await get(member, '/events').expect(200);
    expect(listed.body.items.map((e: { id: string }) => e.id)).toContain(night!.id);

    await post(member, '/chats/open', { kind: 'event', refId: night!.id }).expect(404);
    for (const guest of [member, friend]) {
      const seat = await post(guest, `/events/${night!.id}/registration`).expect(200);
      expect(seat.body.status).toBe('requested');
    }
    expect((await get(member, `/events/${night!.id}`)).body.venue).toBeNull();
    // Two servers at once: everybody comes in once.
    const letIn = await Promise.all([queue.letIn(), queue.letIn()]);
    expect(letIn[0] + letIn[1]).toBe(2);
    expect(await queue.letIn()).toBe(0);
    const mine = await get(member, `/events/${night!.id}`).expect(200);
    expect(mine.body).toMatchObject({ myStatus: 'confirmed', attendeeCount: 2 });
    const told = await ctx.prisma.notification.count({
      where: { userId: member.id, type: 'event_confirmed' },
    });
    expect(told).toBe(1);
    const chat = await post(member, '/chats/open', { kind: 'event', refId: night!.id }).expect(200);
    await post(member, `/chats/${chat.body.conversationId}/messages`, {
      kind: 'POLL',
      body: 'Which game first?',
      poll: { options: ['Ludo', 'Cards'] },
    }).expect(201);
    expect((await get(member, `/events/${night!.id}`)).body.venue).toEqual(expect.any(String));
    // Nobody can call themselves the host.
    await ctx
      .http()
      .patch(`/v1/events/${night!.id}`)
      .set(member.auth)
      .send({ title: 'My night now' })
      .expect(404);
  });

  it('is for the first tier, and lets people in in the order they asked', async () => {
    const [night] = await hostless();
    const path = `/events/${night!.id}/registration`;
    const outsider = await activeUser(ctx, 'Tariq');
    const [first, second, moved] = [
      await activeUser(ctx, 'Uzma'),
      await activeUser(ctx, 'Waqar'),
      await activeUser(ctx, 'Yusra'),
    ];
    await ctx.prisma.user.update({ where: { id: outsider.id }, data: { tier: 2 } });
    const refused = await post(outsider, path).expect(403);
    expect(refused.body.error.code).toBe('event_other_tier');

    for (const guest of [moved, first, second]) await post(guest, path).expect(200);
    await ctx.prisma.user.update({ where: { id: moved.id }, data: { tier: 2 } });
    // Two people are in: one seat is left.
    await ctx.prisma.event.update({ where: { id: night!.id }, data: { capacity: 3 } });
    const stands = async (guest: TestUser) =>
      (await get(guest, `/events/${night!.id}`)).body.myStatus;
    expect(await queue.letIn()).toBe(1);
    expect([await stands(first), await stands(second)]).toEqual(['confirmed', 'requested']);
    expect(await queue.letIn()).toBe(0);

    // The seat somebody gives up goes to the next in line.
    await ctx.http().delete(`/v1${path}`).set(friend.auth).expect(200);
    expect(await queue.letIn()).toBe(1);
    expect([await stands(second), await stands(moved)]).toEqual(['confirmed', 'requested']);
    // Nobody comes in once it has begun.
    await ctx.prisma.user.update({ where: { id: moved.id }, data: { tier: 1 } });
    await ctx.prisma.event.update({ where: { id: night!.id }, data: { capacity: 30 } });
    expect(await queue.letIn(night!.startsAt)).toBe(0);
  });

  it('stays away when an admin cancels it, and comes back the week after', async () => {
    const admin = await createAdmin(ctx, 'SUPER_ADMIN');
    const [night] = await hostless();
    await ctx
      .http()
      .post(`/v1/admin/events/${night!.id}/cancel`)
      .set(admin.auth)
      .send({ reason: 'A public holiday' })
      .expect(200);
    expect(await nights.plan(new Date(), 1)).toBe(0);

    const after = new Date(night!.endsAt.getTime() + HOUR);
    expect(await nights.plan(after, 1)).toBe(1);
    const [, next] = await hostless();
    expect(next!.startsAt.getTime() - night!.startsAt.getTime()).toBe(7 * 24 * HOUR);
  });
});
