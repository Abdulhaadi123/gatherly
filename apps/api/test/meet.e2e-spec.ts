import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { seedReferenceData } from '../src/seed/seed.js';
import { type TestUser, activeUser, createAdmin } from './support/helpers.js';
import { type TestContext, createTestContext } from './support/test-app.js';

// Read when the application module is first imported, so set before the imports run.
vi.hoisted(() => {
  process.env.MEET_FREE_LIKES_PER_DAY = '3';
  process.env.MEET_PLUS_LIKES_PER_DAY = '10';
  process.env.REVENUECAT_WEBHOOK_SECRET = 'test-webhook-secret-123';
});

let ctx: TestContext;
let cities: Array<{ id: string }>;

beforeAll(async () => {
  ctx = await createTestContext();
  await seedReferenceData(ctx.prisma);
  cities = (await ctx.http().get('/v1/cities').expect(200)).body;
});
afterAll(async () => {
  await ctx.close();
});
beforeEach(async () => {
  // Each test builds its own crowd; earlier people must not turn up in its deck.
  await ctx.prisma.userPhoto.deleteMany();
});

const api = (u: TestUser) => ({
  get: (path: string) => ctx.http().get(`/v1${path}`).set(u.auth),
  post: (path: string, body: object = {}) => ctx.http().post(`/v1${path}`).set(u.auth).send(body),
  patch: (path: string, body: object) => ctx.http().patch(`/v1${path}`).set(u.auth).send(body),
  put: (path: string) => ctx.http().put(`/v1${path}`).set(u.auth),
});

interface Extra {
  city?: number;
  gender?: 'MALE' | 'FEMALE';
  born?: string;
  photo?: boolean;
}

async function person(name: string, extra: Extra = {}): Promise<TestUser> {
  const user = await activeUser(ctx, name);
  await ctx.prisma.user.update({
    where: { id: user.id },
    data: {
      cityId: cities[extra.city ?? 0]!.id,
      gender: extra.gender ?? 'MALE',
      dateOfBirth: new Date(extra.born ?? '2000-05-05'),
      lastActiveAt: new Date(),
    },
  });
  if (extra.photo !== false)
    await ctx.prisma.userPhoto.create({
      data: {
        userId: user.id,
        key: `photos/${user.id}/1.jpg`,
        position: 0,
        isMain: true,
        status: 'APPROVED',
      },
    });
  return user;
}

const deck = async (u: TestUser) =>
  (await api(u).get('/meet/deck').expect(200)).body.items as Array<{ id: string }>;
const deckIds = async (u: TestUser) => (await deck(u)).map((c) => c.id);
const swipe = (u: TestUser, target: TestUser, direction: 'like' | 'pass' = 'like') =>
  api(u).post('/meet/swipes', { targetId: target.id, direction });
const status = async (u: TestUser) => (await api(u).get('/meet').expect(200)).body;
const notes = async (u: TestUser) => (await api(u).get('/notifications').expect(200)).body.items;

const webhook = (event: object, secret = 'test-webhook-secret-123') =>
  ctx
    .http()
    .post('/v1/billing/webhook/revenuecat')
    .set('Authorization', `Bearer ${secret}`)
    .send({ event });

const sale = (u: TestUser, over: object = {}) => ({
  type: 'INITIAL_PURCHASE',
  app_user_id: u.id,
  product_id: 'meet_plus_monthly:base',
  store: 'PLAY_STORE',
  transaction_id: randomUUID(),
  original_transaction_id: randomUUID(),
  purchased_at_ms: Date.now(),
  expiration_at_ms: Date.now() + 30 * 86_400_000,
  ...over,
});

describe('the deck', () => {
  it('shows people of my city with a photo, and nobody hidden, blocked, connected or answered', async () => {
    const me = await person('Looking');
    const shown = await person('Shown');
    const elsewhere = await person('Other City', { city: 1 });
    const faceless = await person('No Photo', { photo: false });
    const hidden = await person('Hidden');
    await api(hidden).patch('/me/settings', { showOnMeet: false }).expect(200);
    const blocker = await person('Blocker');
    await api(blocker).put(`/users/${me.id}/block`).expect(204);
    const friend = await person('Friend');
    await ctx.prisma.connection.create({
      data: { requesterId: me.id, addresseeId: friend.id, status: 'ACCEPTED' },
    });

    const cards = await deck(me);
    expect(cards.map((c) => c.id)).toEqual([shown.id]);
    expect(cards[0]).toMatchObject({ recentlyActive: true, photos: [expect.any(String)] });
    // An age range, never the birthday.
    expect(JSON.stringify(cards[0])).not.toMatch(/2000-05-05|dateOfBirth|@/);
    void [elsewhere, faceless];

    await swipe(me, shown, 'pass').expect(200);
    expect(await deck(me)).toEqual([]);
  });

  it('hidden from Meet means seen only by the people I liked, and I can still swipe', async () => {
    const shy = await person('Shy');
    const liked = await person('Liked By Shy');
    const other = await person('Somebody Else');
    await api(shy).patch('/me/settings', { showOnMeet: false }).expect(200);
    expect(await deckIds(other)).not.toContain(shy.id);
    expect(await deckIds(shy)).toContain(liked.id);
    await swipe(shy, liked).expect(200);
    expect(await deckIds(liked)).toContain(shy.id);
    expect(await deckIds(other)).not.toContain(shy.id);
    expect(await status(shy)).toMatchObject({ visible: false, hasPhoto: true });
  });

  it('previews my own card without saying I am active', async () => {
    const me = await person('Previewing');
    const res = await api(me).get('/meet/preview').expect(200);
    expect(res.body).toMatchObject({ id: me.id, recentlyActive: false });
  });

  it('needs a photo', async () => {
    const bare = await person('Bare', { photo: false });
    const other = await person('With Photo');
    expect(await deck(bare)).toEqual([]);
    expect((await swipe(bare, other)).body.error.code).toBe('photo_required');
  });
});

describe('distance', () => {
  it('is shown only when both share it, and forgotten when turned off', async () => {
    const me = await person('Near');
    const them = await person('Far');
    const at = (u: TestUser, latitude: number) =>
      ctx.http().put('/v1/meet/location').set(u.auth).send({ latitude, longitude: 74.36123 });
    expect((await at(me, 31.5)).body.error.code).toBe('distance_off');

    await api(me).patch('/me/settings', { shareDistance: true }).expect(200);
    await at(me, 31.5204).expect(204);
    expect((await deck(me))[0]).toMatchObject({ distanceKm: null });

    await api(them).patch('/me/settings', { shareDistance: true }).expect(200);
    await at(them, 31.6204).expect(204);
    expect((await deck(me))[0]).toMatchObject({ distanceKm: 11 });
    // Only a rough position is ever stored.
    expect(await ctx.prisma.user.findUnique({ where: { id: them.id } })).toMatchObject({
      latitude: 31.62,
      longitude: 74.36,
    });

    await api(them).patch('/me/settings', { shareDistance: false }).expect(200);
    expect((await deck(me))[0]).toMatchObject({ distanceKm: null });
    expect(await ctx.prisma.user.findUnique({ where: { id: them.id } })).toMatchObject({
      latitude: null,
      longitude: null,
    });
  });
});

describe('liking and matching', () => {
  it('two likes connect two people and open their chat', async () => {
    const ali = await person('Ali');
    const sara = await person('Sara', { gender: 'FEMALE' });

    expect((await swipe(ali, sara).expect(200)).body).toEqual({
      matched: false,
      conversationId: null,
      likesLeft: 2,
    });
    // Told that someone did, not who.
    const [hint] = await notes(sara);
    expect(hint.type).toBe('meet_like');
    expect(JSON.stringify(hint)).not.toContain(ali.id);
    expect(await status(sara)).toMatchObject({ likedYouCount: 1 });

    const back = (await swipe(sara, ali).expect(200)).body;
    expect(back).toMatchObject({ matched: true, conversationId: expect.any(String) });
    expect((await notes(ali)).map((n: { type: string }) => n.type)).toEqual(['meet_match']);

    await api(ali)
      .post(`/chats/${back.conversationId}/messages`, { kind: 'TEXT', body: 'Hello' })
      .expect(201);
    expect(await status(sara)).toMatchObject({ likedYouCount: 0 });
    expect(await deckIds(sara)).not.toContain(ali.id);
    // Swiping again says the same thing and makes nothing twice.
    expect((await swipe(ali, sara).expect(200)).body).toMatchObject({
      matched: true,
      conversationId: back.conversationId,
    });
    expect(await ctx.prisma.match.count()).toBe(1);
  });

  it('counts likes, not passes, and stops at the daily limit', async () => {
    const me = await person('Eager');
    const others = [];
    for (let i = 0; i < 5; i++) others.push(await person(`Choice ${i}`));
    await swipe(me, others[0]!, 'pass').expect(200);
    for (const other of others.slice(1, 4)) await swipe(me, other).expect(200);
    const over = await swipe(me, others[4]!);
    expect(over.status).toBe(429);
    expect(over.body.error.code).toBe('likes_used_up');
    // Passing still works.
    await swipe(me, others[4]!, 'pass').expect(200);

    // Meet Plus raises the limit.
    await webhook(sale(me)).expect(200);
    expect(await status(me)).toMatchObject({ likesLeft: 7, plus: { plan: 'monthly' } });
    await swipe(me, others[4]!).expect(200);
  });

  it('someone who liked me and then hid can still be answered', async () => {
    const early = await person('Early');
    const late = await person('Late');
    await swipe(early, late).expect(200);
    await api(early).patch('/me/settings', { showOnMeet: false }).expect(200);
    expect((await swipe(late, early).expect(200)).body.matched).toBe(true);

    const stranger = await person('Stranger');
    await api(late).patch('/me/settings', { showOnMeet: false }).expect(200);
    expect((await swipe(stranger, late)).status).toBe(404);
  });
});

describe('liked you and profile viewers', () => {
  it('gives the number to everyone and the people to Meet Plus', async () => {
    const me = await person('Popular');
    const fan = await person('Fan', { gender: 'FEMALE' });
    await swipe(fan, me).expect(200);
    await api(fan).get(`/users/${me.id}`).expect(200);
    await api(fan).get(`/users/${me.id}`).expect(200);

    const free = (await api(me).get('/meet/liked-you').expect(200)).body;
    expect(free).toEqual({ count: 1, locked: true, items: [], nextCursor: null });
    expect((await api(me).get('/meet/viewers').expect(200)).body).toMatchObject({
      count: 1,
      locked: true,
      items: [],
    });

    // The weekly plan opens viewers; "liked you" is monthly only.
    await webhook(sale(me, { product_id: 'meet_plus_weekly' })).expect(200);
    expect((await api(me).get('/meet/liked-you').expect(200)).body.locked).toBe(true);
    const viewers = (await api(me).get('/meet/viewers').expect(200)).body;
    expect(viewers.items.map((v: { user: { id: string } }) => v.user.id)).toEqual([fan.id]);

    await webhook(sale(me)).expect(200);
    const liked = (await api(me).get('/meet/liked-you').expect(200)).body;
    expect(liked.items.map((v: { user: { id: string } }) => v.user.id)).toEqual([fan.id]);
  });
});

describe('what the stores tell us', () => {
  it('accepts only its secret', async () => {
    const me = await person('Buyer');
    await webhook(sale(me), 'wrong-secret-entirely').expect(401);
    expect(await status(me)).toMatchObject({ plus: null });
  });

  it('follows a subscription to its end, whatever order the news arrives in', async () => {
    const me = await person('Subscriber');
    const id = randomUUID();
    const first = sale(me, { original_transaction_id: id, expiration_at_ms: Date.now() + 60_000 });
    await webhook(first).expect(200);
    await webhook(first).expect(200);
    const renewed = Date.now() + 30 * 86_400_000;
    await webhook({ ...first, type: 'RENEWAL', expiration_at_ms: renewed }).expect(200);
    // Late news about the old period changes nothing.
    await webhook({ ...first, type: 'EXPIRATION' }).expect(200);
    expect((await status(me)).plus.expiresAt).toBe(new Date(renewed).toISOString());

    // Cancelling keeps what was paid for; a refund takes it back.
    const current = { ...first, expiration_at_ms: renewed };
    await webhook({ ...current, type: 'CANCELLATION' }).expect(200);
    expect((await status(me)).plus).not.toBeNull();
    await webhook({ ...current, type: 'CANCELLATION', cancel_reason: 'CUSTOMER_SUPPORT' }).expect(
      200,
    );
    expect((await status(me)).plus).toBeNull();
    expect(await ctx.prisma.subscription.count({ where: { userId: me.id } })).toBe(1);
  });
});

describe('Meet Premium', () => {
  const premium = (u: TestUser, over: object = {}) =>
    webhook(sale(u, { product_id: 'meet_premium_monthly', ...over })).expect(200);
  const say = (u: TestUser, target: TestUser, body = 'Hello there') =>
    api(u).post('/meet/messages', { targetId: target.id, body });

  it('leaves people alone who take messages only after a match', async () => {
    const [me, them] = [await person('Writes First'), await person('Match First')];
    await premium(me);
    const card = async () =>
      (await api(me).get('/meet/deck?limit=20').expect(200)).body.items.find(
        (c: { id: string }) => c.id === them.id,
      );
    expect(await card()).toMatchObject({ takesMessages: true });
    await api(them).patch('/me/settings', { messagesBeforeMatch: false }).expect(200);
    expect(await card()).toMatchObject({ takesMessages: false });
    expect((await say(me, them).expect(403)).body.error.code).toBe('messages_after_match');
    // Nothing was used up, and no like went out with it.
    expect(await status(me)).toMatchObject({ messagesLeft: 10 });
    expect(await status(them)).toMatchObject({ likedYouCount: 0 });

    // Somebody who blocked me is not there at all, whatever they switched off.
    const gone = await person('Blocked Me');
    await api(gone).patch('/me/settings', { messagesBeforeMatch: false }).expect(200);
    await api(gone).put(`/users/${me.id}/block`).expect(204);
    await say(me, gone).expect(404);

    // Once they liked me, my message is the match.
    await swipe(them, me).expect(200);
    await say(me, them).expect(200);
    expect(await status(me)).toMatchObject({ messagesLeft: 10 });
  });

  it('has no like limit and lets me message before a match, ten times a month', async () => {
    const me = await person('Paying');
    const them = await person('Quiet');
    expect((await say(me, them)).body.error.code).toBe('premium_required');
    await premium(me);
    expect(await status(me)).toMatchObject({
      likesLeft: null,
      messagesLeft: 10,
      plus: { plan: 'premium', seesLikedYou: true },
    });

    const { conversationId } = (await say(me, them).expect(200)).body;
    expect(await status(me)).toMatchObject({ messagesLeft: 9 });
    expect(await status(them)).toMatchObject({ likedYouCount: 1 });
    // It is a chat like any other: they can answer without swiping.
    await api(them)
      .post(`/chats/${conversationId}/messages`, { kind: 'TEXT', body: 'Hi' })
      .expect(201);
    // A second message costs nothing more, and a like back makes it a match in the same chat.
    await say(me, them, 'Again').expect(200);
    expect(await status(me)).toMatchObject({ messagesLeft: 9 });
    expect((await swipe(them, me).expect(200)).body).toMatchObject({
      matched: true,
      conversationId,
    });

    await ctx.prisma.conversation.updateMany({
      where: { introducedById: me.id },
      data: { introducedById: null },
    });
    await ctx.prisma.conversation.createMany({
      data: Array.from({ length: 10 }, () => ({
        type: 'DIRECT' as const,
        introducedById: me.id,
        introducedAt: new Date(),
      })),
    });
    const late = await person('Too Late');
    expect((await say(me, late)).body.error.code).toBe('messages_used_up');
  });

  it('comes with one boost each month', async () => {
    const me = await person('Monthly Boost');
    await premium(me);
    expect(await status(me)).toMatchObject({ boostReady: true });
    await api(me).post('/meet/boost', {}).expect(204);
    await ctx.prisma.meetBoost.updateMany({
      where: { userId: me.id },
      data: { endsAt: new Date(Date.now() - 1000) },
    });
    expect(await status(me)).toMatchObject({ boostReady: false, boost: null });
    expect((await api(me).post('/meet/boost', {})).body.error.code).toBe('boost_not_paid');
  });
});

describe('Travel Mode', () => {
  const go = (u: TestUser, cityId: string | null) =>
    ctx.http().put('/v1/meet/travel').set(u.auth).send({ cityId });

  it('shows another city for one free day, then needs Premium', async () => {
    const me = await person('Traveller');
    const local = await person('Local');
    const abroad = await person('Over There', { city: 1 });
    const list = (await api(me).get('/meet/travel/cities').expect(200)).body.items;
    expect(list.map((c: { id: string }) => c.id)).not.toContain(cities[0]!.id);
    expect(list.filter((c: { popular: boolean }) => c.popular)).toHaveLength(3);

    expect(await deckIds(me)).toEqual([local.id]);
    await go(me, cities[1]!.id).expect(204);
    expect(await status(me)).toMatchObject({
      travel: { cityId: cities[1]!.id, endsAt: expect.any(String) },
      travelTrialAvailable: false,
    });
    expect(await deckIds(me)).toEqual([abroad.id]);
    // The people there see a visitor, marked as away.
    const [visitor] = (await deck(abroad)) as Array<{ id: string; away: boolean }>;
    expect(visitor).toMatchObject({ id: me.id, away: true });

    await ctx.prisma.meetTravel.update({
      where: { userId: me.id },
      data: { trialStartedAt: new Date(Date.now() - 2 * 86_400_000) },
    });
    expect(await status(me)).toMatchObject({ travel: null });
    expect(await deckIds(me)).toEqual([local.id]);
    expect((await go(me, cities[1]!.id)).body.error.code).toBe('travel_needs_premium');

    await webhook(sale(me, { product_id: 'meet_premium_monthly' })).expect(200);
    await go(me, cities[1]!.id).expect(204);
    expect(await status(me)).toMatchObject({ travel: { endsAt: null } });
    await go(me, null).expect(204);
    expect(await status(me)).toMatchObject({ travel: null });
  });

  it('shows a visitor and a resident together, the most recently active first', async () => {
    const resident = await person('Stays');
    const visitor = await person('Visits', { city: 1 });
    const me = await person('Looker');
    const ago = (minutes: number) => new Date(Date.now() - minutes * 60_000);
    await ctx.prisma.user.update({ where: { id: resident.id }, data: { lastActiveAt: ago(30) } });
    await ctx.prisma.user.update({ where: { id: visitor.id }, data: { lastActiveAt: ago(10) } });
    await go(visitor, cities[0]!.id).expect(204);
    const ids = await deckIds(me);
    expect(ids.indexOf(visitor.id)).toBeGreaterThanOrEqual(0);
    expect(ids.indexOf(visitor.id)).toBeLessThan(ids.indexOf(resident.id));
  });
});

describe('boosting my profile', () => {
  it('is bought once, started once, and puts me first for the people I chose', async () => {
    const me = await person('Boosted', { gender: 'FEMALE', born: '1995-01-01' });
    const man = await person('Viewer Man');
    const woman = await person('Viewer Woman', { gender: 'FEMALE' });
    // More recently active than me, so without the boost they come first.
    const busy = await person('Busy');
    await ctx.prisma.user.update({
      where: { id: me.id },
      data: { lastActiveAt: new Date(Date.now() - 86_400_000) },
    });

    expect((await api(me).post('/meet/boost', {})).body.error.code).toBe('boost_not_paid');
    const bought = sale(me, {
      type: 'NON_RENEWING_PURCHASE',
      product_id: 'profile_boost_12h',
      price_in_purchased_currency: 1500,
      currency: 'PKR',
    });
    await webhook(bought).expect(200);
    await webhook(bought).expect(200);
    expect(await status(me)).toMatchObject({ boostReady: true, boost: null });
    await api(me).post('/meet/boost', { audience: 'men' }).expect(204);
    expect((await api(me).post('/meet/boost', {})).body.error.code).toBe('boost_running');

    expect((await deckIds(man))[0]).toBe(me.id);
    expect((await deckIds(woman))[0]).not.toBe(me.id);
    await swipe(man, me).expect(200);
    await swipe(woman, me, 'pass').expect(200);
    expect(await status(me)).toMatchObject({
      boostReady: false,
      boost: { impressions: 1, likesGained: 1, passesGained: 1 },
    });
    const { endsAt } = (await status(me)).boost;
    expect(Math.round((Date.parse(endsAt) - Date.now()) / 3_600_000)).toBe(12);
    void busy;
  });

  it('records a boost the store gave away', async () => {
    const me = await person('Given');
    await webhook(
      sale(me, {
        type: 'NON_RENEWING_PURCHASE',
        product_id: 'profile_boost_12h',
        price_in_purchased_currency: 0,
      }),
    ).expect(200);
    expect(await status(me)).toMatchObject({ boostReady: true });
  });
});

describe('admin', () => {
  it('can give Meet Plus or a boost, and it is written down', async () => {
    const me = await person('Lucky');
    const finance = await createAdmin(ctx, 'FINANCE');
    const moderator = await createAdmin(ctx, 'MODERATOR');
    const email = (await ctx.prisma.user.findUniqueOrThrow({ where: { id: me.id } })).email;
    const grant = (grantWhat: string, as = finance) =>
      ctx
        .http()
        .post('/v1/admin/subscriptions')
        .set(as.auth)
        .send({ email, grant: grantWhat, reason: 'Testing' });

    await grant('monthly', moderator).expect(403);
    await grant('monthly').expect(201);
    await grant('boost').expect(201);
    expect(await status(me)).toMatchObject({
      plus: { plan: 'monthly' },
      boost: { impressions: 0 },
    });
    await grant('boost').expect(409);
    const list = (await ctx.http().get('/v1/admin/subscriptions').set(finance.auth).expect(200))
      .body;
    expect(list.items[0]).toMatchObject({ granted: true, user: { id: me.id }, plan: 'MONTHLY' });
    const boosts = (await ctx.http().get('/v1/admin/boosts').set(finance.auth).expect(200)).body;
    expect(boosts.items[0]).toMatchObject({ granted: true, user: { id: me.id } });
    expect(await ctx.prisma.adminAuditLog.count({ where: { entityId: me.id } })).toBe(2);
  });
});
