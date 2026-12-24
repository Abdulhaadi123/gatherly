import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { MaintenanceService } from '../src/modules/maintenance/maintenance.service.js';
import { seedReferenceData } from '../src/seed/seed.js';
import { type TestUser, PASSWORD, activeUser, createAdmin } from './support/helpers.js';
import { type TestContext, createTestContext } from './support/test-app.js';

/** What "deleted" means over time: gone from every screen now, gone from our disks after 30 days. */
const DAY_MS = 86_400_000;
const inDays = (days: number) => new Date(Date.now() + days * DAY_MS);

let ctx: TestContext;
let cityId: string;
const sweep = (now: Date) => ctx.app.get(MaintenanceService).sweep(now);

beforeAll(async () => {
  ctx = await createTestContext();
  await seedReferenceData(ctx.prisma);
  cityId = (await ctx.prisma.city.findFirstOrThrow({ select: { id: true } })).id;
});
afterAll(async () => {
  await ctx.close();
});

/** A post with a picture, answered by somebody else with another one. */
async function conversation(author: TestUser, other: TestUser, name: string) {
  const keys = { post: `posts/${name}.jpg`, comment: `comments/${name}.jpg` };
  ctx.storage.simulateUpload(keys.post);
  ctx.storage.simulateUpload(keys.comment);
  const post = await ctx.prisma.post.create({
    data: {
      authorId: author.id,
      cityId,
      body: name,
      commentCount: 1,
      images: { create: { key: keys.post, position: 0 } },
      comments: { create: { authorId: other.id, body: 'Nice', imageKey: keys.comment } },
    },
    select: { id: true, comments: { select: { id: true } } },
  });
  return { id: post.id, commentId: post.comments[0]!.id, keys };
}

describe('what somebody deletes', () => {
  it('is kept for 30 days and then erased with its files', async () => {
    const [author, other] = [await activeUser(ctx), await activeUser(ctx)];
    const gone = await conversation(author, other, 'gone');
    // Nobody's answer is left, so there is nothing for it to stay for.
    await ctx.prisma.post.update({ where: { id: gone.id }, data: { commentCount: 0 } });
    const stays = await conversation(author, other, 'stays');
    await ctx.http().delete(`/v1/posts/${gone.id}`).set(author.auth).expect(204);

    expect((await sweep(inDays(29))).posts).toBe(0);
    expect(ctx.storage.has(gone.keys.post)).toBe(true);

    expect((await sweep(inDays(31))).posts).toBe(1);
    expect(await ctx.prisma.post.count({ where: { id: gone.id } })).toBe(0);
    expect(await ctx.prisma.comment.count({ where: { id: gone.commentId } })).toBe(0);
    expect(ctx.storage.has(gone.keys.post)).toBe(false);
    expect(ctx.storage.has(gone.keys.comment)).toBe(false);

    expect(ctx.storage.has(stays.keys.post)).toBe(true);
    await ctx.http().get(`/v1/posts/${stays.id}`).set(other.auth).expect(200);
  });

  it('leaves the answers of others, and only its own pictures and earlier words go', async () => {
    const [author, other] = [await activeUser(ctx), await activeUser(ctx)];
    const post = await conversation(author, other, 'answered-post');
    const path = `/v1/posts/${post.id}`;
    await ctx.http().patch(path).set(author.auth).send({ body: 'New words' }).expect(200);
    await ctx.http().delete(path).set(author.auth).expect(204);

    expect((await sweep(inDays(29))).leftPosts).toBe(0);
    expect((await sweep(inDays(31))).leftPosts).toBe(1);
    expect((await sweep(inDays(31))).leftPosts).toBe(0);
    expect(ctx.storage.has(post.keys.post)).toBe(false);
    expect(ctx.storage.has(post.keys.comment)).toBe(true);
    expect(await ctx.prisma.postVersion.count({ where: { postId: post.id } })).toBe(0);
    const left = await ctx.http().get(path).set(other.auth).expect(200);
    expect(left.body).toMatchObject({ isLeft: true, commentCount: 1 });
  });

  it('is kept as proof while a report about it is open', async () => {
    const [author, other] = [await activeUser(ctx), await activeUser(ctx)];
    const post = await conversation(author, other, 'reported');
    await ctx
      .http()
      .post(`/v1/posts/${post.id}/report`)
      .set(other.auth)
      .send({ reason: 'spam' })
      .expect(201);
    await ctx.prisma.post.update({ where: { id: post.id }, data: { commentCount: 0 } });
    await ctx.http().delete(`/v1/posts/${post.id}`).set(author.auth).expect(204);

    expect((await sweep(inDays(31))).posts).toBe(0);
    await ctx.prisma.report.updateMany({
      where: { targetId: post.id },
      data: { status: 'ACTIONED' },
    });
    expect((await sweep(inDays(31))).posts).toBe(1);
  });

  it('includes everything they wrote or sold when they delete the account', async () => {
    const [leaver, other] = [await activeUser(ctx), await activeUser(ctx)];
    const theirs = await conversation(leaver, other, 'theirs');
    const answered = await conversation(other, leaver, 'answered');
    ctx.storage.simulateUpload('thrift/lamp.jpg');
    const listing = await ctx.prisma.thriftListing.create({
      data: {
        sellerId: leaver.id,
        cityId,
        title: 'Lamp',
        priceMinor: 90_000,
        photoKey: 'thrift/lamp.jpg',
        status: 'APPROVED',
      },
    });

    await ctx
      .http()
      .post('/v1/me/delete-account')
      .set(leaver.auth)
      .send({ password: PASSWORD })
      .expect(204);

    await ctx.http().get(`/v1/posts/${theirs.id}`).set(other.auth).expect(404);
    const post = await ctx.http().get(`/v1/posts/${answered.id}`).set(other.auth).expect(200);
    expect(post.body.commentCount).toBe(0);
    await ctx.http().get(`/v1/thrift/${listing.id}`).set(other.auth).expect(404);
    expect(ctx.storage.has('thrift/lamp.jpg')).toBe(false);

    await sweep(inDays(31));
    expect(await ctx.prisma.post.count({ where: { authorId: leaver.id } })).toBe(0);
    expect(await ctx.prisma.comment.count({ where: { authorId: leaver.id } })).toBe(0);
    expect(ctx.storage.has(answered.keys.comment)).toBe(false);
    expect(ctx.storage.has(answered.keys.post)).toBe(true);
  });

  it('can be asked for by mail: the owner deletes the account, and only the right one', async () => {
    const [asked, owner, helper] = [
      await activeUser(ctx),
      await createAdmin(ctx, 'SUPER_ADMIN'),
      await createAdmin(ctx, 'ADMIN'),
    ];
    const erase = (auth: TestUser['auth'], email: string) =>
      ctx
        .http()
        .post(`/v1/admin/users/${asked.id}/erase`)
        .set(auth)
        .send({ email, reason: 'Asked by mail' });

    await erase(helper.auth, asked.email).expect(403);
    await erase(owner.auth, 'somebody-else@example.com').expect(409);
    await erase(owner.auth, asked.email).expect(204);
    await erase(owner.auth, asked.email).expect(404);

    const left = await ctx.prisma.user.findUniqueOrThrow({ where: { id: asked.id } });
    expect(left).toMatchObject({ status: 'DELETED', displayName: 'Deleted user' });
    expect(await ctx.prisma.adminAuditLog.count({ where: { entityId: asked.id } })).toBe(1);
    await ctx.http().get('/v1/me').set(asked.auth).expect(401);
  });
});
