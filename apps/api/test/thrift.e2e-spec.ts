import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { seedReferenceData } from '../src/seed/seed.js';
import { activeUser, createAdmin, type TestAdmin, type TestUser } from './support/helpers.js';
import { createTestContext, type TestContext } from './support/test-app.js';

let ctx: TestContext;
let cities: { id: string }[];
let moderator: TestAdmin;

beforeAll(async () => {
  ctx = await createTestContext();
  await seedReferenceData(ctx.prisma);
  cities = await ctx.prisma.city.findMany({ where: { isActive: true }, select: { id: true } });
  moderator = await createAdmin(ctx, 'MODERATOR');
});
afterAll(() => ctx.close());

const api = (u: { auth: { Authorization: string } }) => ({
  get: (path: string) => ctx.http().get(`/v1${path}`).set(u.auth),
  post: (path: string, body: object = {}) => ctx.http().post(`/v1${path}`).set(u.auth).send(body),
  patch: (path: string, body: object = {}) => ctx.http().patch(`/v1${path}`).set(u.auth).send(body),
  put: (path: string) => ctx.http().put(`/v1${path}`).set(u.auth),
  del: (path: string) => ctx.http().delete(`/v1${path}`).set(u.auth),
});
async function person(name: string, city = 0): Promise<TestUser> {
  const user = await activeUser(ctx, name);
  await ctx.prisma.user.update({ where: { id: user.id }, data: { cityId: cities[city]!.id } });
  return user;
}
async function offer(seller: TestUser, title = 'Denim jacket, size M', priceMinor = 150_000) {
  const { key } = (
    await api(seller)
      .post('/thrift/photo-upload-url', { contentType: 'image/jpeg', sizeBytes: 200_000 })
      .expect(201)
  ).body;
  ctx.storage.simulateUpload(key, 200_000, 'image/jpeg');
  return api(seller).post('/thrift', { title, priceMinor, photoKey: key });
}
const titles = async (who: TestUser, query = '') =>
  (await api(who).get(`/thrift${query}`).expect(200)).body.items.map(
    (l: { title: string }) => l.title,
  );
const decide = (id: string, body: object) => api(moderator).patch(`/admin/listings/${id}`, body);

describe('Thrift', () => {
  it('shows an item in its city once a moderator let it through', async () => {
    const [seller, buyer, abroad] = [
      await person('Seller'),
      await person('Buyer'),
      await person('Far Away', 1),
    ];
    const { id } = (await offer(seller).then((r) => (expect(r.status).toBe(201), r))).body;
    expect(await titles(buyer)).toEqual([]);
    await api(buyer).get(`/thrift/${id}`).expect(404);
    expect((await api(seller).get('/thrift/mine').expect(200)).body.items[0]).toMatchObject({
      id,
      status: 'PENDING',
    });

    expect((await api(moderator).get('/admin/waiting').expect(200)).body.listings).toBe(1);
    const queue = (await api(moderator).get('/admin/listings').expect(200)).body.items;
    expect(queue).toMatchObject([{ id, seller: { displayName: 'Seller' }, priceMinor: 150_000 }]);
    const both = await Promise.all([
      decide(id, { decision: 'approve' }),
      decide(id, { decision: 'reject', reason: 'No' }),
      decide(id, { decision: 'approve' }),
    ]);
    // "No" is not a reason; of the two who approved, one was first.
    expect(both.map((r) => r.status).sort()).toEqual([200, 400, 409]);
    expect(
      await ctx.prisma.notification.count({
        where: { userId: seller.id, type: 'listing_approved' },
      }),
    ).toBe(1);

    expect(await titles(buyer)).toEqual(['Denim jacket, size M']);
    expect(await titles(buyer, '?q=JACKET')).toHaveLength(1);
    expect(await titles(buyer, '?q=lamp')).toEqual([]);
    expect(await titles(abroad)).toEqual([]);
    expect((await api(buyer).get(`/thrift/${id}`).expect(200)).body).toMatchObject({
      isMine: false,
      seller: { displayName: 'Seller' },
    });

    await api(buyer).post(`/thrift/${id}/sold`).expect(404);
    await api(seller)
      .post(`/thrift/${id}/sold`)
      .expect((r) => expect(r.status).toBeLessThan(300));
    expect(await titles(buyer)).toEqual([]);
  });

  it('checks the price and the photo, and how many wait at once', async () => {
    const [seller, other] = [await person('Many Things'), await person('Photo Owner')];
    expect((await offer(seller, 'Too cheap', 29_999)).status).toBe(400);
    const stolen = (
      await api(other)
        .post('/thrift/photo-upload-url', { contentType: 'image/jpeg', sizeBytes: 1000 })
        .expect(201)
    ).body.key;
    ctx.storage.simulateUpload(stolen, 1000, 'image/jpeg');
    await api(seller)
      .post('/thrift', { title: 'Not my photo', priceMinor: 50_000, photoKey: stolen })
      .expect(400);
    const sent = [];
    for (let i = 0; i < 6; i += 1) sent.push((await offer(seller, `Thing ${i}`)).status);
    expect(sent).toEqual([201, 201, 201, 201, 201, 409]);
  });

  it('opens a chat with the seller, who can answer; a block closes it', async () => {
    const [seller, buyer] = [await person('Chatty Seller'), await person('Chatty Buyer')];
    const { id } = (await offer(seller, 'Bookshelf')).body;
    await decide(id, { decision: 'approve' }).expect(200);
    await api(seller)
      .post(`/thrift/${id}/contact`)
      .expect((r) => {
        expect(r.body.error.code).toBe('own_listing');
      });
    const chat =
      (await api(buyer).post(`/thrift/${id}/contact`).expect((r) => expect(r.status).toBeLessThan(300))) // prettier-ignore
      .body.conversationId as string;
    await api(buyer).post(`/chats/${chat}/messages`, { body: 'Still there?' }).expect(201);
    await api(seller).post(`/chats/${chat}/messages`, { body: 'Yes' }).expect(201);
    // Writing about an item is not a friendship: no calls.
    await api(buyer).post(`/chats/${chat}/call`).expect(403);

    await api(seller).put(`/users/${buyer.id}/block`).expect(204);
    expect(await titles(buyer)).not.toContain('Bookshelf');
    await api(buyer).get(`/thrift/${id}`).expect(404);
    await api(buyer).post(`/chats/${chat}/messages`, { body: 'Hello?' }).expect(403);
  });

  it('can be reported and taken down', async () => {
    const [seller, buyer] = [await person('Odd Seller'), await person('Watchful Buyer')];
    const { id } = (await offer(seller, 'Something odd')).body;
    await decide(id, { decision: 'approve' }).expect(200);
    await api(buyer)
      .post(`/thrift/${id}/report`, { reason: 'scam' })
      .expect((r) => {
        expect(r.status, JSON.stringify(r.body)).toBeLessThan(300);
      });
    const report = (await api(moderator).get('/admin/reports').expect(200)).body.items.find(
      (r: { targetId?: string; content?: { text: string } }) => r.content?.text === 'Something odd',
    );
    expect(report.content).toMatchObject({ author: { id: seller.id }, removed: false });
    await api(moderator).post(`/admin/reports/${report.id}/take-down`).expect(200);
    expect(await titles(buyer)).not.toContain('Something odd');
  });
});
