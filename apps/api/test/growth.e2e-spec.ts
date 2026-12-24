import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Prisma } from '../src/generated/prisma/client.js';
import { BroadcastsService } from '../src/modules/broadcasts/broadcasts.service.js';
import { LogPushSender } from '../src/modules/push/push.sender.js';
import { RecapsService } from '../src/modules/recaps/recaps.service.js';
import { SmallGroupsService } from '../src/modules/small-groups/small-groups.service.js';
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
import { createTestContext, type TestContext } from './support/test-app.js';

const DAY_MS = 86_400_000;
let ctx: TestContext;
let cityId: string;
let otherCityId: string;
let admin: TestAdmin;

beforeAll(async () => {
  ctx = await createTestContext();
  await seedReferenceData(ctx.prisma);
  const cities = await ctx.prisma.city.findMany({ where: { isActive: true }, take: 2 });
  [cityId, otherCityId] = [cities[0]!.id, cities[1]!.id];
  admin = await createAdmin(ctx, 'ADMIN');
});
afterAll(() => ctx.close());

const api = (u: { auth: { Authorization: string } }) => ({
  get: (path: string) => ctx.http().get(`/v1${path}`).set(u.auth),
  post: (path: string, body: object = {}) => ctx.http().post(`/v1${path}`).set(u.auth).send(body),
  put: (path: string, body: object = {}) => ctx.http().put(`/v1${path}`).set(u.auth).send(body),
  patch: (path: string, body: object = {}) => ctx.http().patch(`/v1${path}`).set(u.auth).send(body),
});
async function person(name: string, data: Prisma.UserUncheckedUpdateInput = {}): Promise<TestUser> {
  const user = await activeUser(ctx, name);
  await ctx.prisma.user.update({ where: { id: user.id }, data: { cityId, ...data } });
  return user;
}
const befriend = (a: TestUser, b: TestUser) =>
  ctx.prisma.connection.create({
    data: { requesterId: a.id, addresseeId: b.id, status: 'ACCEPTED', respondedAt: new Date() },
  });
const switchTo = (user: TestUser, data: Prisma.UserSettingsUpdateInput) =>
  ctx.prisma.userSettings.update({ where: { userId: user.id }, data });
const told = (user: TestUser, type: string) =>
  ctx.prisma.notification.count({ where: { userId: user.id, type } });

describe('invite one friend', () => {
  const longAgo = new Date(Date.now() - 30 * DAY_MS);
  const newcomer = async (name: string) => {
    const user = await signUp(ctx, { displayName: name });
    await ctx.prisma.user.update({
      where: { id: user.id },
      data: {
        cityId,
        dateOfBirth: new Date('2000-01-01'),
        gender: 'FEMALE',
        emailVerifiedAt: new Date(),
        photos: { create: { key: `users/${user.id}/photos/a.jpg`, position: 0, isMain: true } },
      },
    });
    return user;
  };
  const finish = (user: TestUser, referralCode?: string) =>
    api(user).post('/me/onboarding/complete', referralCode ? { referralCode } : {});

  it('lets one person in at once, and only one', async () => {
    const fresh = await person('Fresh Member');
    expect((await api(fresh).get('/me/referral').expect(200)).body).toMatchObject({
      code: null,
      used: false,
      availableAt: expect.any(String),
    });

    const member = await person('Old Member', { approvedAt: longAgo });
    const { code } = (await api(member).get('/me/referral').expect(200)).body;
    expect(code).toMatch(/^[A-Z0-9]{8}$/);
    expect((await api(member).get('/me/referral')).body.code).toBe(code);

    const [one, two] = [await newcomer('First Friend'), await newcomer('Second Friend')];
    const results = await Promise.all([finish(one, code.toLowerCase()), finish(two, code)]);
    expect(results.map((r) => r.status).sort()).toEqual([200, 404]);
    const [winner, loser] = results[0]!.status === 200 ? [one, two] : [two, one];
    const entered = await ctx.prisma.user.findUniqueOrThrow({
      where: { id: winner.id },
      select: { status: true, approvedAt: true, photos: { select: { status: true } } },
    });
    expect(entered).toMatchObject({ status: 'ACTIVE', photos: [{ status: 'APPROVED' }] });
    // Inside at once, although "pending" was remembered a moment ago.
    await api(winner).get('/promos').expect(200);
    expect((await api(member).get('/me/referral')).body).toMatchObject({ code, used: true });
    expect(
      (await api(admin).get(`/admin/users/${winner.id}`).expect(200)).body.invitedBy,
    ).toMatchObject({ id: member.id });

    // The other one is where they were, and can still go the usual way.
    await api(loser).get('/promos').expect(403);
    await finish(loser).expect(200);
    await api(loser).get('/promos').expect(403);
    const waiting = await ctx.prisma.user.findUniqueOrThrow({ where: { id: loser.id } });
    expect(waiting).toMatchObject({ status: 'PENDING_APPROVAL' });
  });

  it('does not work with a code of somebody who was thrown out or is new', async () => {
    const banned = await person('Banned Member', { approvedAt: longAgo });
    const { code } = (await api(banned).get('/me/referral').expect(200)).body;
    await ctx.prisma.user.update({ where: { id: banned.id }, data: { status: 'BANNED' } });
    const guest = await newcomer('Hopeful');
    expect((await finish(guest, code).expect(404)).body.error.code).toBe('referral_not_found');
    await finish(guest, 'nope').expect(400);
  });
});

describe('promos and "help us grow"', () => {
  it('show what runs now in my city, written by an admin', async () => {
    const [me, elsewhere] = [
      await person('Local'),
      await person('Traveller', { cityId: otherCityId }),
    ];
    const promo = (title: string, extra: object = {}) =>
      api(admin).post('/admin/growth/promos', {
        title,
        cityId,
        startsAt: new Date(Date.now() - 1000).toISOString(),
        endsAt: new Date(Date.now() + DAY_MS).toISOString(),
        ...extra,
      });
    const mine = (await promo('Free chai').expect(201)).body.id as string;
    await promo('Everywhere', { cityId: null, link: 'https://example.com/offer' }).expect(201);
    await promo('Tomorrow', { startsAt: new Date(Date.now() + 1000 * 60).toISOString() }).expect(
      201,
    );
    await promo('Bad link', { link: 'javascript:alert(1)' }).expect(400);
    await promo('Backwards', { endsAt: new Date(0).toISOString() }).expect(400);
    const titles = async (u: TestUser) =>
      (await api(u).get('/promos').expect(200)).body.items.map((p: { title: string }) => p.title);
    expect(await titles(me)).toEqual(['Everywhere', 'Free chai']);
    expect(await titles(elsewhere)).toEqual(['Everywhere']);
    await api(admin).patch(`/admin/growth/promos/${mine}`, { isActive: false }).expect(200);
    expect(await titles(me)).toEqual(['Everywhere']);

    expect((await api(me).get('/support').expect(200)).body).toEqual({
      instructions: null,
      sponsors: [],
    });
    await api(admin).put('/admin/growth/support', { instructions: 'Test bank 123' }).expect(200);
    await api(admin).post('/admin/growth/sponsors', { name: 'Tea House', cityId }).expect(201);
    expect((await api(me).get('/support')).body).toMatchObject({
      instructions: 'Test bank 123',
      sponsors: [{ name: 'Tea House' }],
    });
    expect((await api(elsewhere).get('/support')).body.sponsors).toEqual([]);

    // Only for admins; moderators judge people and content.
    const moderator = await createAdmin(ctx, 'MODERATOR');
    await api(moderator).get('/admin/growth/promos').expect(403);
  });
});

describe('campaigns', () => {
  it('reach everybody of a city exactly once, also when two servers send', async () => {
    const people = await Promise.all([person('Reader One'), person('Reader Two')]);
    const outsider = await person('Reader Abroad', { cityId: otherCityId });
    const quiet = await person('Reader Quiet');
    await switchTo(quiet, { pushDiscovery: false });
    const token = `ExponentPushToken[quiet]`;
    await api(quiet).post('/devices', { platform: 'android', pushToken: token }).expect(200);

    const body = { name: 'Hello', title: 'New this week', body: 'Come and see', cityId };
    const { id } = (await api(admin).post('/admin/growth/campaigns', body).expect(201)).body;
    const later = new Date(Date.now() + DAY_MS).toISOString();
    const next = (
      await api(admin)
        .post('/admin/growth/campaigns', { ...body, scheduledFor: later })
        .expect(201)
    ).body.id;

    const sender = ctx.app.get(BroadcastsService);
    // Two runs at the same moment stand for two servers.
    const work = (sender as unknown as { work(now: Date): Promise<number> }).work.bind(sender);
    await Promise.all([work(new Date()), work(new Date())]);
    for (const p of [...people, quiet]) expect(await told(p, 'campaign')).toBe(1);
    expect(await told(outsider, 'campaign')).toBe(0);
    // The switch keeps the phone still; the list in the app has it.
    expect(ctx.app.get(LogPushSender).sent.filter((m) => m.to === token)).toEqual([]);

    const listed = (await api(admin).get('/admin/growth/campaigns').expect(200)).body.items;
    expect(listed.find((c: { id: string }) => c.id === id)).toMatchObject({ status: 'SENT' });
    await api(admin).post(`/admin/growth/campaigns/${id}/cancel`).expect(409);
    await api(admin).post(`/admin/growth/campaigns/${next}/cancel`).expect(200);
    await work(new Date(Date.now() + 2 * DAY_MS));
    expect(await told(people[0]!, 'campaign')).toBe(1);
  });

  it('go out over some minutes when there are very many to tell', async () => {
    const reader = await person('Patient Reader');
    const body = { name: 'Big', title: 'For everybody', body: 'Come and see', cityId };
    await api(admin).post('/admin/growth/campaigns', body).expect(201);
    const now = new Date();
    // As if other servers had already told as many as one minute may hear.
    await ctx.redis.set(`broadcasts:${Math.floor(now.getTime() / 60_000)}`, '10');
    const sender = ctx.app.get(BroadcastsService);
    const work = (sender as unknown as { work(now: Date): Promise<number> }).work.bind(sender);
    await work(now);
    expect(await told(reader, 'campaign')).toBe(0);
    await work(new Date(now.getTime() + 60_000));
    expect(await told(reader, 'campaign')).toBe(1);
  });
});

describe('the weekly recap', () => {
  it('is made once on Monday morning, and names nobody who does not want it', async () => {
    const [busy, shy, reader] = [
      await person('Busy Bee'),
      await person('Shy One'),
      await person('Recap Reader'),
    ];
    await switchTo(shy, { weeklyRecap: false });
    await befriend(reader, busy);
    for (const [author, times] of [
      [busy, 2],
      [shy, 3],
    ] as const)
      await ctx.prisma.post.createMany({
        data: Array.from({ length: times }, (_, i) => ({
          authorId: author.id,
          body: `Post ${i}`,
          cityId,
        })),
      });
    const chat = (
      await api(reader).post('/chats/open', { kind: 'direct', refId: busy.id }).expect(200)
    ).body.conversationId;
    await api(reader).post(`/chats/${chat}/messages`, { body: 'Hi' }).expect(201);
    await api(busy).post(`/chats/${chat}/messages`, { body: 'Hello' }).expect(201);

    expect((await api(reader).get('/recaps/latest').expect(200)).body).toEqual({ recap: null });
    // Next Monday, half past eight and then half past nine in Karachi.
    const now = new Date();
    const monday = new Date(now.getTime() + ((8 - now.getUTCDay()) % 7 || 7) * DAY_MS);
    const at = (utc: string) => new Date(`${monday.toISOString().slice(0, 10)}T${utc}:00Z`);
    const recaps = ctx.app.get(RecapsService);
    expect(await recaps.run(at('03:30'))).toBe(0);
    const work = (recaps as unknown as { work(now: Date): Promise<number> }).work.bind(recaps);
    const active = await ctx.prisma.city.count({ where: { isActive: true } });
    const made = await Promise.all([work(at('04:30')), work(at('04:30'))]);
    expect(made[0]! + made[1]!).toBe(active);

    const { recap } = (await api(reader).get('/recaps/latest').expect(200)).body;
    expect(recap.numbers.posts).toBeGreaterThanOrEqual(5);
    const names = recap.mostActive.map((u: { displayName: string }) => u.displayName);
    expect(names).toContain('Busy Bee');
    expect(names).not.toContain('Shy One');
    expect(recap.mine).toMatchObject({
      connections: 1,
      messages: 1,
      closest: { user: { displayName: 'Busy Bee' }, messages: 2 },
    });
    // Somebody I blocked is not named to me either.
    await api(reader).put(`/users/${busy.id}/block`).expect(204);
    const after = (await api(reader).get('/recaps/latest')).body.recap;
    expect(JSON.stringify(after.mostActive)).not.toContain('Busy Bee');

    await ctx.app.get(BroadcastsService).run(at('04:31'));
    expect(await told(reader, 'weekly_recap')).toBe(1);
  });
});

describe('friend activity', () => {
  it('shows what friends joined, unless they switched it off', async () => {
    const [me, open, closed] = [
      await person('Watcher'),
      await person('Open Friend'),
      await person('Closed Friend'),
    ];
    const stranger = await person('Some Stranger');
    await befriend(me, open);
    await befriend(closed, me);
    await switchTo(closed, { activityToFriends: false });
    const [, circleId] = await circleOf(ctx, cityId, 1);
    await ctx.prisma.communityMember.createMany({
      data: [open, closed, stranger].map((u) => ({ communityId: circleId, userId: u.id })),
    });
    const { items } = (await api(me).get('/friends/activity').expect(200)).body;
    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({
      kind: 'circle',
      refId: circleId,
      user: { displayName: 'Open Friend' },
    });
  });
});

describe('small groups', () => {
  it('put people of one age together who asked for it, and not again for two weeks', async () => {
    const people = await Promise.all(
      Array.from({ length: 5 }, (_, i) =>
        person(`Joiner ${i}`, { cityId: otherCityId, dateOfBirth: new Date(`200${i}-05-01`) }),
      ),
    );
    const older = await person('Joiner Older', {
      cityId: otherCityId,
      dateOfBirth: new Date('1970-01-01'),
    });
    const bystander = await person('Not Asked', {
      cityId: otherCityId,
      dateOfBirth: new Date('2001-01-01'),
    });
    for (const p of [...people, older]) await switchTo(p, { smallGroupActivities: true });
    const service = ctx.app.get(SmallGroupsService);
    const city = { id: otherCityId, name: 'Elsewhere' };
    expect(await service.groupUp(city, new Date())).toBe(1);
    const chat = (await api(people[0]!).get('/chats?tab=people').expect(200)).body.items[0];
    expect(chat).toMatchObject({ kind: 'group' });
    const { items } = (
      await api(people[0]!).get(`/chats/${chat.conversationId}/members`).expect(200)
    ).body;
    const inside = items.map((m: { user: { id: string } }) => m.user.id);
    expect(inside.sort()).toEqual(people.map((p) => p.id).sort());
    expect(inside).not.toContain(bystander.id);
    expect(await told(people[0]!, 'chat_small_group')).toBe(1);
    expect(await service.groupUp(city, new Date())).toBe(0);
    // Anyone can leave, although nobody runs the group.
    const { conversationId } = chat;
    await ctx
      .http()
      .delete(`/v1/chats/${conversationId}/members/${people[0]!.id}`)
      .set(people[0]!.auth)
      .expect(204);
  });
});

describe('the admin overview', () => {
  it('counts members and days, and approves a page of profiles at once', async () => {
    const [ready, unfinished] = [
      await signUp(ctx, { displayName: 'Ready' }),
      await signUp(ctx, { displayName: 'Unfinished' }),
    ];
    await completeOnboarding(ctx, ready);
    const { body } = await api(admin)
      .post('/admin/users/approve', { ids: [ready.id, unfinished.id] })
      .expect(200);
    expect(body).toEqual({ approved: [ready.id], skipped: [unfinished.id] });

    const metrics = (await api(admin).get('/admin/metrics').expect(200)).body;
    expect(metrics.days).toHaveLength(30);
    expect(metrics.days.at(-1).signUps).toBeGreaterThan(0);
    expect(metrics.members).toBe(await ctx.prisma.user.count({ where: { status: 'ACTIVE' } }));
  });
});
