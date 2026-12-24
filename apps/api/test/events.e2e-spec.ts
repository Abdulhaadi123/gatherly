import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { EventDigestService } from '../src/modules/events/event-digest.service.js';
import { seedReferenceData } from '../src/seed/seed.js';
import { type TestAdmin, type TestUser, activeUser, createAdmin } from './support/helpers.js';
import { type TestContext, createTestContext } from './support/test-app.js';

let ctx: TestContext;
let cities: Array<{ id: string }>;
let finance: TestAdmin;
let moderator: TestAdmin;

beforeAll(async () => {
  ctx = await createTestContext();
  await seedReferenceData(ctx.prisma);
  cities = (await ctx.http().get('/v1/cities').expect(200)).body;
  finance = await createAdmin(ctx, 'FINANCE');
  moderator = await createAdmin(ctx, 'MODERATOR');
});
afterAll(async () => {
  await ctx.close();
});
// Lists are about one city, so each test starts with an empty calendar. The ledger cannot be
// emptied (it is append-only), so money tests only look at their own people.
beforeEach(async () => {
  await ctx.prisma.event.updateMany({ data: { status: 'CANCELLED' } });
});

const api = (u: TestUser) => ({
  get: (path: string) => ctx.http().get(`/v1${path}`).set(u.auth),
  post: (path: string, body: object = {}) => ctx.http().post(`/v1${path}`).set(u.auth).send(body),
  put: (path: string, body: object = {}) => ctx.http().put(`/v1${path}`).set(u.auth).send(body),
  patch: (path: string, body: object = {}) => ctx.http().patch(`/v1${path}`).set(u.auth).send(body),
  del: (path: string) => ctx.http().delete(`/v1${path}`).set(u.auth),
});
const desk = (admin: TestAdmin) => ({
  get: (path: string) => ctx.http().get(`/v1/admin${path}`).set(admin.auth),
  post: (path: string, body: object = {}) =>
    ctx.http().post(`/v1/admin${path}`).set(admin.auth).send(body),
});

async function person(name: string, gender: 'MALE' | 'FEMALE' = 'MALE'): Promise<TestUser> {
  const user = await activeUser(ctx, name);
  await ctx.prisma.user.update({ where: { id: user.id }, data: { cityId: cities[0]!.id, gender } });
  return user;
}

async function picture(user: TestUser, route: string): Promise<string> {
  const ticket = (
    await api(user).post(route, { contentType: 'image/png', sizeBytes: 900 }).expect(201)
  ).body;
  ctx.storage.simulateUpload(ticket.key, 900, 'image/png');
  return ticket.key;
}

const inHours = (hours: number) => new Date(Date.now() + hours * 3_600_000).toISOString();

async function input(host: TestUser, extra: object = {}) {
  return {
    title: 'Sunday cricket in the park',
    description: 'Bring your own bat. Everyone is welcome.',
    category: 'SPORTS',
    startsAt: inHours(48),
    endsAt: inHours(50),
    area: 'Gulgasht',
    venue: 'Gate 2, Shah Shams Park',
    coverKey: await picture(host, '/events/cover-upload-url'),
    conductAccepted: true,
    ...extra,
  };
}

async function host(name: string, extra: object = {}) {
  const user = await person(name);
  const res = await api(user).post('/events', await input(user, extra));
  expect(res.status, JSON.stringify(res.body)).toBe(201);
  return { user, id: res.body.id as string };
}

async function paidEvent(name: string, ticket: object = {}) {
  const user = await person(name);
  await api(user)
    .put('/me/payout-account', {
      provider: 'Meezan Bank',
      accountTitle: 'Test Host',
      accountNumber: 'PK36SCBL0000001123456702',
    })
    .expect(200);
  const res = await api(user).post(
    '/events',
    await input(user, {
      ticketTypes: [{ name: 'Standard ticket', priceMinor: 100_000, ...ticket }],
    }),
  );
  expect(res.status, JSON.stringify(res.body)).toBe(201);
  return { user, id: res.body.id as string, type: res.body.ticketTypes[0].id as string };
}

const detail = async (u: TestUser, id: string) =>
  (await api(u).get(`/events/${id}`).expect(200)).body;
const register = (u: TestUser, id: string, body: object = {}) =>
  api(u).post(`/events/${id}/registration`, body);
const ids = async (u: TestUser, query = '') =>
  (await api(u).get(`/events${query}`).expect(200)).body.items.map((e: { id: string }) => e.id);

/** Moves an event into the past, the way time would. */
const finish = (id: string) =>
  ctx.prisma.event.update({
    where: { id },
    data: { startsAt: new Date(Date.now() - 7_200_000), endsAt: new Date(Date.now() - 3_600_000) },
  });

/** The day people have to say something was wrong is over. */
const settle = (id: string) =>
  ctx.prisma.event.update({
    where: { id },
    data: {
      startsAt: new Date(Date.now() - 100_000_000),
      endsAt: new Date(Date.now() - 90_000_000),
    },
  });

async function sendReceipt(buyer: TestUser, eventId: string, reference: string) {
  const proofKey = await picture(buyer, '/payments/proof-upload-url');
  return api(buyer).post(`/events/${eventId}/payment`, { reference, proofKey });
}

const ledger = async (accountId: string) =>
  (
    await ctx.prisma.ledgerEntry.findMany({
      where: { accountId },
      orderBy: { id: 'asc' },
      select: { direction: true, amountMinor: true, reason: true },
    })
  ).map((e) => `${e.direction} ${e.amountMinor} ${e.reason}`);

describe('hosting', () => {
  it('publishes an event others in the city can see, without the exact place', async () => {
    const { user, id } = await host('Event Host');
    const guest = await person('Event Guest');
    expect(await detail(user, id)).toMatchObject({
      myStatus: 'host',
      venue: 'Gate 2, Shah Shams Park',
      isPaid: false,
    });
    expect(await ids(guest)).toEqual([id]);
    expect(await detail(guest, id)).toMatchObject({
      venue: null,
      myStatus: 'none',
      registrationOpen: true,
    });
  });

  it("duplicates an earlier event of mine, picture and all, but not someone else's", async () => {
    const { user, id } = await host('Repeat Host');
    const other = await person('Copy Cat');
    const again = async (who: TestUser) =>
      api(who).post('/events', {
        ...(await input(who)),
        coverKey: undefined,
        duplicatedFromId: id,
      });
    expect((await again(user)).status).toBe(201);
    expect((await again(other)).status).toBe(404);
    const bare = await api(user).post('/events', { ...(await input(user)), coverKey: undefined });
    expect(bare.status).toBe(400);
  });

  it('refuses bank details, past times and an unaccepted code of conduct', async () => {
    const user = await person('Careless Host');
    for (const extra of [
      { description: 'Send money to PK36 SCBL 0000 0011 2345 6702 first' },
      { description: 'My account is 1234 5678 9012 3456, pay there' },
      { startsAt: inHours(-2), endsAt: inHours(1) },
      { endsAt: inHours(47) },
      { conductAccepted: false },
    ]) {
      const res = await api(user).post('/events', await input(user, extra));
      expect(res.status, JSON.stringify(extra)).toBe(400);
    }
  });

  it('asks for a payout account before selling, and for tickets of at least Rs 300', async () => {
    const user = await person('New Seller');
    const tickets = (priceMinor: number) => ({ ticketTypes: [{ name: 'Standard', priceMinor }] });
    const cheap = await api(user).post('/events', await input(user, tickets(10_000)));
    expect(cheap.status).toBe(400);
    const res = await api(user).post('/events', await input(user, tickets(50_000)));
    expect(res.body.error.code).toBe('payout_account_required');
  });

  it('lets the description be left out, and a change does not wipe one', async () => {
    const { user, id } = await host('Brief Host', { description: undefined });
    expect((await detail(user, id)).description).toBe('');
    await api(user).patch(`/events/${id}`, { description: 'Now with a few words.' }).expect(200);
    await api(user).patch(`/events/${id}`, { title: 'Renamed evening' }).expect(200);
    expect((await detail(user, id)).description).toBe('Now with a few words.');
  });

  it('keeps who may attend, and tells people when the time moves', async () => {
    const { user, id } = await host('Moving Host');
    const guest = await person('Moved Guest');
    await register(guest, id).expect(200);
    expect((await api(user).patch(`/events/${id}`, { audience: 'MEN_ONLY' })).status).toBe(400);
    await api(user)
      .patch(`/events/${id}`, { startsAt: inHours(72), endsAt: inHours(74) })
      .expect(200);
    const notes = (await api(guest).get('/notifications').expect(200)).body.items;
    expect(notes[0]).toMatchObject({ type: 'event_changed' });
    expect((await api(guest).patch(`/events/${id}`, { title: 'Mine now' })).status).toBe(404);
  });

  it('pages upcoming events soonest first, with a fixed number of queries', async () => {
    const user = await person('Busy Host');
    const viewer = await person('Busy Viewer');
    const made: string[] = [];
    const make = async (hours: number) =>
      (
        await api(user)
          .post(
            '/events',
            await input(user, { startsAt: inHours(hours), endsAt: inHours(hours + 1) }),
          )
          .expect(201)
      ).body.id as string;
    made.push(await make(30), await make(20));
    // The first request also looks up who is asking, which is cached after that.
    await api(viewer).get('/events').expect(200);
    const small = await ctx.countQueries(() => api(viewer).get('/events').expect(200));
    for (const hours of [40, 50, 60]) made.push(await make(hours));
    expect(await ctx.countQueries(() => api(viewer).get('/events').expect(200))).toBe(small);

    const first = (await api(viewer).get('/events?limit=2').expect(200)).body;
    const second = await ids(viewer, `?limit=2&cursor=${first.nextCursor}`);
    expect([...first.items.map((e: { id: string }) => e.id), ...second]).toEqual([
      made[1],
      made[0],
      made[2],
      made[3],
    ]);
  });
});

describe('free seats', () => {
  it('confirms once however often it is tapped, shows the place, and can be given up', async () => {
    const { id } = await host('Free Host');
    const guest = await person('Free Guest');
    const [a, b] = await Promise.all([register(guest, id), register(guest, id)]);
    expect([a.body.status, b.body.status]).toEqual(['confirmed', 'confirmed']);
    expect(await detail(guest, id)).toMatchObject({
      attendeeCount: 1,
      venue: 'Gate 2, Shah Shams Park',
    });
    expect(await ids(guest, '?going=true')).toEqual([id]);

    await api(guest).del(`/events/${id}/registration`).expect(200);
    expect(await detail(guest, id)).toMatchObject({ attendeeCount: 0, venue: null });
    expect((await register(guest, id).expect(200)).body.status).toBe('confirmed');
    expect((await detail(guest, id)).attendeeCount).toBe(1);
  });

  it('never gives the last seat to two people', async () => {
    const { id } = await host('Small Host', { capacity: 1 });
    const [first, second] = [await person('Quick One'), await person('Quick Two')];
    const results = await Promise.all([register(first, id), register(second, id)]);
    expect(results.map((r) => r.status).sort()).toEqual([200, 409]);
    expect(results.find((r) => r.status === 409)!.body.error.code).toBe('event_full');
    expect((await detail(first, id)).attendeeCount).toBe(1);
  });

  it('waits for the host when asked to, and only the hosts decide', async () => {
    const { user, id } = await host('Choosy Host', { requiresApproval: true });
    const guest = await person('Waiting Guest');
    const other = await person('Nosy Person');
    expect((await register(guest, id).expect(200)).body.status).toBe('requested');
    expect((await detail(guest, id)).venue).toBeNull();
    expect((await detail(user, id)).pendingRequests).toBe(1);

    expect((await api(other).get(`/events/${id}/attendees`)).status).toBe(403);
    const waiting = (await api(user).get(`/events/${id}/attendees`).expect(200)).body.items;
    const path = `/events/${id}/attendees/${waiting[0].registrationId}`;
    expect((await api(other).post(path, { decision: 'accept' })).status).toBe(403);
    await api(user).post(path, { decision: 'accept' }).expect(200);
    expect((await detail(guest, id)).myStatus).toBe('confirmed');
    expect((await api(user).post(path, { decision: 'accept' })).status).toBe(404);
  });

  it('keeps a women-only event to women, and closes before the start', async () => {
    const { id } = await host('Circle Of Women', { audience: 'WOMEN_ONLY' });
    const man = await person('A Man');
    const woman = await person('A Woman', 'FEMALE');
    expect((await register(man, id)).body.error.code).toBe('event_not_for_you');
    await register(woman, id).expect(200);

    const soon = await host('Soon Host', { startsAt: inHours(2), endsAt: inHours(3) });
    expect((await register(woman, soon.id)).body.error.code).toBe('registration_closed');
  });

  it('lets an accepted co-host run the guest list', async () => {
    const main = await person('Main Host');
    const helper = await person('Co Host');
    await ctx.prisma.connection.create({
      data: { requesterId: main.id, addresseeId: helper.id, status: 'ACCEPTED' },
    });
    const id = (
      await api(main)
        .post('/events', await input(main, { coHostIds: [helper.id] }))
        .expect(201)
    ).body.id;
    expect((await detail(helper, id)).coHostInvite).toBe(true);
    expect((await api(helper).get(`/events/${id}/attendees`)).status).toBe(403);
    await api(helper).post(`/events/${id}/co-host`, { decision: 'accept' }).expect(204);
    await api(helper).get(`/events/${id}/attendees`).expect(200);
    expect((await detail(main, id)).coHosts).toHaveLength(1);
  });
});

describe('paid tickets', () => {
  it('confirms the seat only when the receipt is verified, and writes the money once', async () => {
    const event = await paidEvent('Ticket Host');
    const buyer = await person('Ticket Buyer');
    expect((await register(buyer, event.id)).body.error.code).toBe('ticket_type_required');
    const seat = await register(buyer, event.id, { ticketTypeId: event.type }).expect(200);
    expect(seat.body.status).toBe('payment_pending');
    expect((await detail(buyer, event.id)).venue).toBeNull();

    const sent = await sendReceipt(buyer, event.id, 'trx-1001');
    expect(sent.body.status).toBe('SUBMITTED');
    expect((await sendReceipt(buyer, event.id, 'trx-1001')).body.id).toBe(sent.body.id);
    expect((await api(buyer).del(`/events/${event.id}/registration`)).body.error.code).toBe(
      'payment_under_review',
    );

    const queue = (await desk(finance).get('/payments').expect(200)).body.items;
    expect(queue.find((p: { id: string }) => p.id === sent.body.id)).toMatchObject({
      amountMinor: 100_000,
      reference: 'TRX-1001',
    });
    expect((await desk(moderator).get('/payments')).status).toBe(403);

    const path = `/payments/${sent.body.id}/verify`;
    const both = await Promise.all([desk(finance).post(path), desk(finance).post(path)]);
    expect(both.map((r) => r.status).sort()).toEqual([200, 409]);
    expect(await detail(buyer, event.id)).toMatchObject({
      myStatus: 'confirmed',
      venue: 'Gate 2, Shah Shams Park',
    });
    expect(await ledger(event.user.id)).toEqual(['CREDIT 85000 HOST_EARNING']);
    expect(await ledger(buyer.id)).toEqual(['DEBIT 100000 TICKET_SALE']);
  });

  it('lets one receipt pay once, and a rejected buyer try again', async () => {
    const event = await paidEvent('Strict Host');
    const [one, two] = [await person('Payer One'), await person('Payer Two')];
    for (const who of [one, two])
      await register(who, event.id, { ticketTypeId: event.type }).expect(200);
    const first = await sendReceipt(one, event.id, 'TRX-2001');
    expect((await sendReceipt(two, event.id, 'trx-2001')).body.error.code).toBe('reference_used');
    await desk(finance)
      .post(`/payments/${first.body.id}/reject`, { reason: 'blurred' })
      .expect(200);
    expect((await detail(one, event.id)).myRegistration).toMatchObject({
      status: 'payment_pending',
      payment: { status: 'FAILED' },
    });
    expect((await sendReceipt(one, event.id, 'TRX-2001')).body.status).toBe('SUBMITTED');
  });

  it('counts two taps as one, both when paying and when asking for the money back', async () => {
    const event = await paidEvent('Double Tap Host');
    const buyer = await person('Double Tapper');
    await register(buyer, event.id, { ticketTypeId: event.type }).expect(200);
    const sent = await Promise.all([
      sendReceipt(buyer, event.id, 'TRX-7001'),
      sendReceipt(buyer, event.id, 'TRX-7002'),
    ]);
    expect(sent.map((r) => r.body.status)).toEqual(['SUBMITTED', 'SUBMITTED']);
    expect(sent[0]!.body.id).toBe(sent[1]!.body.id);
    expect(await ctx.prisma.payment.count({ where: { userId: buyer.id } })).toBe(1);

    await desk(finance).post(`/payments/${sent[0]!.body.id}/verify`).expect(200);
    const ask = () =>
      api(buyer).post(`/events/${event.id}/refund`, {
        reason: 'I cannot come after all',
        accountDetails: 'Easypaisa 0300 7654321',
      });
    const asked = await Promise.all([ask(), ask()]);
    expect(asked.map((r) => r.status).sort()).toEqual([200, 409]);
    expect(await ctx.prisma.refundRequest.count({ where: { userId: buyer.id } })).toBe(1);
  });

  it('is cancelled and refunded when its host deletes their account', async () => {
    const event = await paidEvent('Vanishing Host');
    const buyer = await person('Left Holding');
    await register(buyer, event.id, { ticketTypeId: event.type }).expect(200);
    const sent = await sendReceipt(buyer, event.id, 'TRX-8001');
    await desk(finance).post(`/payments/${sent.body.id}/verify`).expect(200);
    await api(event.user).post('/me/delete-account', { password: event.user.password }).expect(204);

    // The page stays open to whoever holds a ticket, and the refund is already there.
    expect(await detail(buyer, event.id)).toMatchObject({ status: 'CANCELLED', host: null });
    expect((await api(await person('Passer By')).get(`/events/${event.id}`)).status).toBe(404);
    const notes = (await api(buyer).get('/notifications').expect(200)).body.items;
    expect(notes.map((n: { type: string }) => n.type)).toContain('event_cancelled');
    expect(await ctx.prisma.refundRequest.count({ where: { userId: buyer.id } })).toBe(1);
    // Money is still on their account, so where to send it is kept until that is settled.
    expect(await ctx.prisma.hostPayoutAccount.count({ where: { userId: event.user.id } })).toBe(1);
  });

  it('frees an unpaid seat for someone else once its time has passed', async () => {
    const event = await paidEvent('One Seat Host', { quantity: 1 });
    const slow = await person('Slow Payer');
    const keen = await person('Keen Payer');
    const choose = { ticketTypeId: event.type };
    await register(slow, event.id, choose).expect(200);
    expect((await register(keen, event.id, choose)).body.error.code).toBe('ticket_sold_out');

    await ctx.prisma.registration.updateMany({
      where: { userId: slow.id },
      data: { paymentDueAt: new Date(Date.now() - 1000) },
    });
    await register(keen, event.id, choose).expect(200);
    expect((await detail(slow, event.id)).myStatus).toBe('cancelled');
    expect((await detail(keen, event.id)).attendeeCount).toBe(1);
  });

  it('pays the host a day after the event, and only once', async () => {
    const event = await paidEvent('Earning Host');
    const buyer = await person('Earning Buyer');
    await register(buyer, event.id, { ticketTypeId: event.type }).expect(200);
    const sent = await sendReceipt(buyer, event.id, 'TRX-3001');
    await desk(finance).post(`/payments/${sent.body.id}/verify`).expect(200);
    expect((await api(event.user).get('/me/earnings').expect(200)).body).toEqual({
      balanceMinor: 85_000,
      availableMinor: 0,
      paidOutMinor: 0,
    });
    const early = await desk(finance).post('/payouts', {
      hostId: event.user.id,
      reference: 'OUT-1',
    });
    expect(early.body.error.code).toBe('nothing_to_pay');

    const dueNow = async () =>
      (await desk(finance).get('/payouts/due').expect(200)).body.items.map(
        (d: { host: { id: string } }) => d.host.id,
      );
    await finish(event.id);
    expect((await api(event.user).get('/me/earnings').expect(200)).body.availableMinor).toBe(0);
    expect(await dueNow()).not.toContain(event.user.id);

    await settle(event.id);
    const due = (await desk(finance).get('/payouts/due').expect(200)).body.items;
    expect(due.find((d: { host: { id: string } }) => d.host.id === event.user.id)).toMatchObject({
      availableMinor: 85_000,
      account: { provider: 'Meezan Bank', accountNumber: 'PK36SCBL0000001123456702' },
    });
    const pay = () => desk(finance).post('/payouts', { hostId: event.user.id, reference: 'OUT-2' });
    const both = await Promise.all([pay(), pay()]);
    expect(both.map((r) => r.status).sort()).toEqual([201, 409]);
    expect((await api(event.user).get('/me/earnings').expect(200)).body).toEqual({
      balanceMinor: 0,
      availableMinor: 0,
      paidOutMinor: 85_000,
    });
  });

  it('takes no money for a cancelled event, and holds back what is being refunded', async () => {
    const event = await paidEvent('Holding Host');
    const [paid, late] = [await person('Has Paid'), await person('Too Late')];
    for (const who of [paid, late])
      await register(who, event.id, { ticketTypeId: event.type }).expect(200);
    const sent = await sendReceipt(paid, event.id, 'TRX-5001');
    const refundable = async (who: typeof paid) =>
      (await api(who).get('/payments/refundable').expect(200)).body.items;
    expect(await refundable(paid)).toEqual([]);
    await desk(finance).post(`/payments/${sent.body.id}/verify`).expect(200);
    expect(await refundable(paid)).toMatchObject([{ eventId: event.id, amountMinor: 100_000 }]);
    expect(await refundable(late)).toEqual([]);
    await api(paid)
      .post(`/events/${event.id}/refund`, {
        reason: 'I cannot come after all',
        accountDetails: 'Easypaisa 0300 7654321',
      })
      .expect(200);
    expect(await refundable(paid)).toEqual([]);
    // One open case holds the money of the whole event, not only that ticket.
    const alsoPaid = await sendReceipt(late, event.id, 'TRX-5003');
    await desk(finance).post(`/payments/${alsoPaid.body.id}/verify`).expect(200);
    await settle(event.id);
    expect((await api(event.user).get('/me/earnings').expect(200)).body).toMatchObject({
      balanceMinor: 170_000,
      availableMinor: 0,
    });
    const due = (await desk(finance).get('/payouts/due').expect(200)).body.items;
    expect(due.map((d: { host: { id: string } }) => d.host.id)).not.toContain(event.user.id);

    const other = await paidEvent('Stopping Host');
    await register(late, other.id, { ticketTypeId: other.type }).expect(200);
    await api(other.user).del(`/events/${other.id}`).expect(204);
    expect((await sendReceipt(late, other.id, 'TRX-5002')).body.error.code).toBe('nothing_to_pay');
  });

  it('refunds everyone who paid when the event is cancelled, reversing the ledger', async () => {
    const event = await paidEvent('Cancelling Host');
    const buyer = await person('Refunded Buyer');
    await register(buyer, event.id, { ticketTypeId: event.type }).expect(200);
    const sent = await sendReceipt(buyer, event.id, 'TRX-4001');
    await desk(finance).post(`/payments/${sent.body.id}/verify`).expect(200);
    expect((await api(buyer).del(`/events/${event.id}/registration`)).body.error.code).toBe(
      'use_refund',
    );
    await api(event.user).del(`/events/${event.id}`).expect(204);
    // Cancelling opens the refund, but the buyer still has to say where to pay it.
    expect((await api(buyer).get('/payments/refundable').expect(200)).body.items).toHaveLength(1);

    await api(buyer)
      .post(`/events/${event.id}/refund`, {
        reason: 'The event was cancelled',
        accountDetails: 'Easypaisa 0300 1234567',
      })
      .expect(200);
    const open = (await desk(finance).get('/refunds').expect(200)).body.items;
    const mine = open.find((r: { user: { id: string } }) => r.user.id === buyer.id);
    expect(mine).toMatchObject({ amountMinor: 100_000, accountDetails: 'Easypaisa 0300 1234567' });

    expect((await desk(finance).post(`/refunds/${mine.id}/paid`)).status).toBe(409);
    await desk(finance).post(`/refunds/${mine.id}/approve`).expect(200);
    await desk(finance).post(`/refunds/${mine.id}/paid`).expect(200);
    expect(await ledger(event.user.id)).toEqual([
      'CREDIT 85000 HOST_EARNING',
      'DEBIT 85000 REFUND',
    ]);
    expect((await detail(buyer, event.id)).myStatus).toBe('refunded');
    // The buyer heard about both steps.
    const notes = (await api(buyer).get('/notifications').expect(200)).body.items;
    expect(notes.map((n: { type: string }) => n.type)).toEqual(
      expect.arrayContaining(['event_refund_approved', 'event_refund_sent']),
    );
  });
});

describe('after the event', () => {
  it('takes one rating from each person who was there, and ranks the hosts', async () => {
    const { user, id } = await host('Rated Host');
    const guest = await person('Rating Guest');
    const absent = await person('Absent Person');
    await register(guest, id).expect(200);
    const rate = (who: TestUser) => api(who).post(`/events/${id}/review`, { rating: 4 });
    expect((await rate(guest)).status).toBe(403);
    await finish(id);
    expect((await rate(absent)).status).toBe(403);
    expect((await detail(guest, id)).myRating).toBeNull();
    await rate(guest).expect(204);
    expect((await rate(guest)).status).toBe(409);
    expect((await detail(guest, id)).myRating).toBe(4);
    expect((await detail(absent, id)).myRating).toBeNull();
    expect((await detail(guest, id)).hostRating).toEqual({ average: 4, count: 1 });
    // Kept on the host too: their profile and the top-rated badge read it from there.
    expect((await api(user).get('/me').expect(200)).body.hostRating).toEqual({
      average: 4,
      count: 1,
    });
    const top = (await api(guest).get('/events/top-hosts').expect(200)).body.items;
    expect(top[0]).toMatchObject({ user: { id: user.id }, average: 4 });
    expect(await ids(guest, '?when=past')).toContain(id);
    expect(await ids(guest)).toEqual([]);
    const past = (await api(guest).get('/events?when=past').expect(200)).body.items;
    expect(past.find((e: { id: string }) => e.id === id).rating).toEqual({ average: 4, count: 1 });
  });

  it('are searched by title, host name or circle name, and unrated ones say so', async () => {
    const { id } = await host('Zainab Organiser', { title: 'Quiet reading hour' });
    const guest = await person('Searching Guest');
    expect(await ids(guest, '?q=reading')).toEqual([id]);
    expect(await ids(guest, '?q=zainab')).toEqual([id]);
    expect(await ids(guest, '?q=nothing-like-it')).toEqual([]);
    const [card] = (await api(guest).get('/events').expect(200)).body.items;
    expect(card.rating).toBeNull();
  });

  it('lists the areas with something coming up, and finds events by one of them', async () => {
    const guest = await person('Area Guest');
    await host('Far Host', { title: 'By the river', area: 'Riverside Walk' });
    const { id } = await host('Second Far Host', { title: 'Also there', area: 'Riverside Walk' });
    const areas = (await api(guest).get('/events/areas').expect(200)).body.items;
    // Busiest first, and each named once.
    expect(areas[0]).toBe('Riverside Walk');
    expect(new Set(areas).size).toBe(areas.length);
    expect(await ids(guest, '?q=riverside')).toContain(id);
  });
});

describe('the photo wall, invitations and the events desk', () => {
  const wall = async (who: TestUser, id: string) =>
    (await api(who).get(`/events/${id}/photos`).expect(200)).body.items as Array<{
      id: string;
      canRemove: boolean;
    }>;
  const addPhoto = async (who: TestUser, id: string) => {
    const key = await picture(who, '/events/photo-upload-url');
    return api(who).post(`/events/${id}/photos`, { key });
  };

  it('takes pictures from people who were there, once it has started', async () => {
    const { user, id } = await host('Photo Host');
    const [guest, other] = [await person('Photo Guest'), await person('Photo Stranger')];
    await register(guest, id).expect(200);
    expect((await addPhoto(guest, id)).body.error.code).toBe('cannot_add_photo');
    await finish(id);
    expect((await addPhoto(other, id)).status).toBe(403);
    expect((await addPhoto(guest, id)).status).toBe(204);

    const [mine] = await wall(guest, id);
    expect(mine?.canRemove).toBe(true);
    expect((await wall(other, id))[0]?.canRemove).toBe(false);
    expect((await api(other).del(`/events/${id}/photos/${mine!.id}`)).status).toBe(404);
    await api(user).del(`/events/${id}/photos/${mine!.id}`).expect(204);
    expect(await wall(guest, id)).toEqual([]);
  });

  it('puts pictures and clips in the feed too, where they can be liked and taken back', async () => {
    const { user, id } = await host('Clip Host');
    const [guest, other] = [await person('Clip Guest'), await person('Clip Reader')];
    await register(guest, id).expect(200);
    const upload = async (who: TestUser) => {
      const ticket = (
        await api(who)
          .post('/posts/video-upload-url', { contentType: 'video/mp4', sizeBytes: 5000 })
          .expect(201)
      ).body;
      ctx.storage.simulateUpload(ticket.key, 5000, 'video/mp4');
      return ticket.key as string;
    };
    const share = async (who: TestUser) =>
      api(who).post(`/events/${id}/clips`, { videoKey: await upload(who) });
    expect((await share(guest)).body.error.code).toBe('cannot_add_photo');
    await finish(id);
    expect((await share(other)).status).toBe(403);
    const clip = (await share(guest)).body;
    expect(clip).toMatchObject({
      canRemove: true,
      isMine: true,
      event: { id, title: 'Sunday cricket in the park' },
    });
    expect(clip.videoUrl).toBeTruthy();
    await addPhoto(guest, id);
    const [photo] = await wall(other, id);

    // The wall holds pictures and the clips row holds clips; the feed holds both.
    expect(await wall(other, id)).toHaveLength(1);
    const clips = async (who: TestUser) =>
      (await api(who).get(`/events/${id}/clips`).expect(200)).body.items;
    expect(await clips(other)).toMatchObject([{ id: clip.id, canRemove: false }]);
    expect(await clips(user)).toMatchObject([{ id: clip.id, canRemove: true }]);
    const feed = async () =>
      ((await api(other).get('/posts').expect(200)).body.items as { id: string }[]).map(
        (p) => p.id,
      );
    expect(await feed()).toEqual(expect.arrayContaining([clip.id, photo!.id]));
    await api(other).put(`/posts/${clip.id}/like`).expect(200);
    await api(other).post(`/posts/${clip.id}/comments`, { body: 'What a day' }).expect(201);
    expect((await clips(guest))[0]).toMatchObject({ likeCount: 1, commentCount: 1 });

    expect((await api(other).del(`/events/${id}/clips/${clip.id}`)).status).toBe(404);
    await api(user).del(`/events/${id}/clips/${clip.id}`).expect(204);
    await api(guest).del(`/posts/${photo!.id}`).expect(204);
    expect(await clips(other)).toEqual([]);
    expect(await wall(other, id)).toEqual([]);
    expect((await feed()).filter((p) => p === clip.id || p === photo!.id)).toEqual([]);
  });

  it('shows what people wrote, on the page and under the card, until a moderator removes it', async () => {
    const { user, id } = await host('Reviewed Host');
    const guests = [await person('First Reviewer'), await person('Second Reviewer')] as const;
    for (const guest of guests) await register(guest, id).expect(200);
    await finish(id);
    await api(guests[0])
      .post(`/events/${id}/review`, { rating: 5, body: 'Lovely crowd' })
      .expect(204);
    await api(guests[1])
      .post(`/events/${id}/review`, { rating: 1, body: 'Rude words' })
      .expect(204);

    const reviews = async (who: TestUser) =>
      (await api(who).get(`/events/${id}/reviews`).expect(200)).body.items;
    const [rude] = await reviews(guests[0]);
    expect(rude).toMatchObject({ rating: 1, body: 'Rude words', isMine: false });
    expect(await detail(guests[0], id)).toMatchObject({
      rating: { average: 3, count: 2 },
      quote: 'Rude words',
    });

    const report = (who: TestUser) =>
      api(who).post(`/events/${id}/reviews/${rude.id}/report`, { reason: 'harassment' });
    expect((await report(guests[1])).body.error.code).toBe('cannot_report_self');
    await report(user).expect(201);
    const queue = (await desk(moderator).get('/reports').expect(200)).body.items;
    const filed = queue.find((r: { targetId: string }) => r.targetId === rude.id);
    expect(filed).toMatchObject({ targetType: 'REVIEW', content: { text: '1/5 Rude words' } });
    await desk(moderator).post(`/reports/${filed.id}/take-down`).expect(200);

    expect(await reviews(guests[0])).toMatchObject([{ rating: 5, isMine: true }]);
    expect(await detail(guests[0], id)).toMatchObject({
      rating: { average: 5, count: 1 },
      hostRating: { average: 5, count: 1 },
      quote: 'Lovely crowd',
    });
  });

  it('counts the people still waiting for a seat', async () => {
    const { id } = await host('Busy Host', { requiresApproval: true });
    const guest = await person('Waiting Guest');
    await register(guest, id).expect(200);
    const [card] = (await api(guest).get('/events').expect(200)).body.items;
    expect(card).toMatchObject({ id, attendeeCount: 0, pendingCount: 1, quote: null, skill: null });
  });

  it('asks connections along, once a day, and nobody else', async () => {
    const { id } = await host('Inviting Host');
    const [me, friend, stranger] = [
      await person('Inviter'),
      await person('Invited Friend'),
      await person('Not A Friend'),
    ];
    await ctx.prisma.connection.create({
      data: { requesterId: me.id, addresseeId: friend.id, status: 'ACCEPTED' },
    });
    const ask = (userIds: string[]) => api(me).post(`/events/${id}/invites`, { userIds });
    expect((await ask([stranger.id])).body.error.code).toBe('can_only_invite_friends');
    expect((await ask([friend.id, stranger.id]).expect(200)).body).toEqual({ invited: 1 });
    await ask([friend.id]).expect(200);
    const notes = (await api(friend).get('/notifications').expect(200)).body.items;
    expect(notes.filter((n: { type: string }) => n.type === 'event_invite')).toHaveLength(1);
  });

  it("lists one host's events wherever they are", async () => {
    const { user, id } = await host('Far Host');
    const viewer = await person('Far Viewer');
    await ctx.prisma.user.update({ where: { id: viewer.id }, data: { cityId: cities[1]!.id } });
    expect(await ids(viewer)).toEqual([]);
    expect(await ids(viewer, `?hostId=${user.id}`)).toEqual([id]);
  });

  it('lets moderators feature and cancel, and lets a refunded person ask again', async () => {
    const event = await paidEvent('Desk Host');
    const buyer = await person('Desk Buyer');
    await register(buyer, event.id, { ticketTypeId: event.type }).expect(200);
    const sent = await sendReceipt(buyer, event.id, 'TRX-6001');
    await desk(finance).post(`/payments/${sent.body.id}/verify`).expect(200);

    const listed = (await desk(moderator).get('/events').expect(200)).body.items;
    expect(listed.find((e: { id: string }) => e.id === event.id)).toMatchObject({
      isPaid: true,
      attendeeCount: 1,
      openReports: 0,
    });
    await ctx
      .http()
      .patch(`/v1/admin/events/${event.id}/featured`)
      .set(moderator.auth)
      .send({ featured: true })
      .expect(200);
    expect((await detail(buyer, event.id)).isFeatured).toBe(true);
    expect((await desk(finance).get('/events')).status).toBe(403);

    await api(buyer)
      .post(`/events/${event.id}/refund`, {
        reason: 'Plans changed',
        accountDetails: 'Easypaisa 0300 1112223',
      })
      .expect(200);
    const open = (await desk(finance).get('/refunds').expect(200)).body.items;
    const mine = open.find((r: { user: { id: string } }) => r.user.id === buyer.id);
    await desk(finance).post(`/refunds/${mine.id}/approve`).expect(200);
    await desk(finance).post(`/refunds/${mine.id}/paid`).expect(200);
    const again = await register(buyer, event.id, { ticketTypeId: event.type }).expect(200);
    expect(again.body.status).toBe('payment_pending');

    await desk(moderator).post(`/events/${event.id}/cancel`, { reason: 'unsafe' }).expect(200);
    expect((await detail(buyer, event.id)).status).toBe('CANCELLED');
    expect((await desk(moderator).post(`/events/${event.id}/cancel`)).status).toBe(404);
  });
});

describe('saving, reporting and blocking', () => {
  it('saves an event, hides it across a block, and lets a moderator take it down', async () => {
    const { user, id } = await host('Reported Host');
    const viewer = await person('Careful Viewer');
    await api(viewer).put(`/saved/event/${id}`).expect(200);
    const saved = (await api(viewer).get('/saved/events').expect(200)).body.items;
    expect(saved.map((e: { id: string }) => e.id)).toEqual([id]);

    await api(viewer).post(`/events/${id}/report`, { reason: 'spam' }).expect(201);
    const report = await ctx.prisma.report.findFirstOrThrow({ where: { targetId: id } });
    await desk(moderator).post(`/reports/${report.id}/take-down`, { resolution: 'no' }).expect(200);
    expect((await api(viewer).get(`/events/${id}`)).status).toBe(404);
    expect((await detail(user, id)).status).toBe('CANCELLED');

    const other = await host('Blocked Host');
    await ctx.prisma.block.create({ data: { blockerId: viewer.id, blockedId: other.user.id } });
    expect((await api(viewer).get(`/events/${other.id}`)).status).toBe(404);
    expect(await ids(viewer)).toEqual([]);
  });
});

describe('the events email, every ten days', () => {
  it('lists what the person may attend, only when it is due and wanted', async () => {
    const digest = ctx.app.get(EventDigestService);
    await host('Open Host');
    const sana = await person('Sana', 'FEMALE');
    await api(sana)
      .post('/events', await input(sana, { title: 'Ladies evening', audience: 'WOMEN_ONLY' }))
      .expect(201);
    const tiered = await host('Tier Host', { title: 'First tier supper' });
    await ctx.prisma.event.update({ where: { id: tiered.id }, data: { minTier: 1 } });
    const reader = await person('Digest Reader');
    await ctx.prisma.user.update({ where: { id: reader.id }, data: { tier: 2 } });
    const silent = await person('No Thanks');
    const fresh = await person('Just Joined');
    const elevenDaysAgo = new Date(Date.now() - 11 * 86_400_000);
    for (const [user, createdAt] of [
      [reader, elevenDaysAgo],
      [silent, elevenDaysAgo],
      [fresh, new Date()],
    ] as const)
      await ctx.prisma.user.update({
        where: { id: user.id },
        data: { emailVerifiedAt: new Date(), createdAt },
      });
    await ctx.prisma.userSettings.upsert({
      where: { userId: silent.id },
      update: { emailUpcomingEvents: false },
      create: { userId: silent.id, emailUpcomingEvents: false },
    });
    const mailOf = (who: TestUser) =>
      ctx.mailer.sent.filter((m) => m.to === who.email && m.subject.startsWith('Coming up'));

    await digest.run();
    expect(mailOf(reader)).toHaveLength(1);
    expect(mailOf(reader)[0]!.text).toContain('Sunday cricket in the park');
    expect(mailOf(reader)[0]!.text).not.toContain('Ladies evening');
    expect(mailOf(reader)[0]!.text).not.toContain('First tier supper');
    expect(mailOf(silent)).toHaveLength(0);
    expect(mailOf(fresh)).toHaveLength(0);

    // Asking again the same day sends nothing; ten days on, it is due once more.
    await digest.run();
    expect(mailOf(reader)).toHaveLength(1);
    await ctx.prisma.user.update({
      where: { id: reader.id },
      data: { eventDigestAt: elevenDaysAgo, tier: 1 },
    });
    await digest.run();
    expect(mailOf(reader)).toHaveLength(2);
    expect(mailOf(reader)[1]!.text).toContain('First tier supper');
  });
});
