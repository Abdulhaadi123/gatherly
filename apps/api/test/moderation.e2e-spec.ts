import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { seedReferenceData } from '../src/seed/seed.js';
import { type TestAdmin, type TestUser, activeUser, createAdmin } from './support/helpers.js';
import { type TestContext, createTestContext } from './support/test-app.js';

let ctx: TestContext;
let cityId: string;
let moderator: TestAdmin;
let support: TestAdmin;

beforeAll(async () => {
  ctx = await createTestContext();
  await seedReferenceData(ctx.prisma);
  cityId = (await ctx.http().get('/v1/cities').expect(200)).body[0].id;
  moderator = await createAdmin(ctx, 'MODERATOR');
  support = await createAdmin(ctx, 'SUPPORT');
});
afterAll(async () => {
  await ctx.close();
});

const api = (u: TestUser) => ({
  get: (path: string) => ctx.http().get(`/v1${path}`).set(u.auth),
  post: (path: string, body: object = {}) => ctx.http().post(`/v1${path}`).set(u.auth).send(body),
});

async function person(name: string): Promise<TestUser> {
  const user = await activeUser(ctx, name);
  await ctx.prisma.user.update({ where: { id: user.id }, data: { cityId } });
  return user;
}

const reportFor = (targetId: string) =>
  ctx.prisma.report.findFirstOrThrow({ where: { targetId }, orderBy: { id: 'asc' } });
const takeDown = (reportId: string, as = moderator) =>
  ctx
    .http()
    .post(`/v1/admin/reports/${reportId}/take-down`)
    .set(as.auth)
    .send({ resolution: 'Breaks the guidelines' });

describe('moderating reported content', () => {
  it('shows the moderator what was said and who said it, even for an anonymous post', async () => {
    const author = await person('Hidden Author');
    const reporter = await person('Reporter One');
    const post = (
      await api(author).post('/posts', { body: 'nasty words', isAnonymous: true }).expect(201)
    ).body;
    await api(reporter).post(`/posts/${post.id}/report`, { reason: 'harassment' }).expect(201);

    const queue = (await ctx.http().get('/v1/admin/reports').set(moderator.auth).expect(200)).body;
    const entry = queue.items.find((r: { targetId: string }) => r.targetId === post.id);
    expect(entry.content).toEqual({
      text: 'nasty words',
      author: { id: author.id, displayName: 'Hidden Author' },
      anonymous: true,
      removed: false,
      media: [],
    });
  });

  it('shows the moderator the pictures and the video, not only the words', async () => {
    const author = await person('Film Maker');
    const reporter = await person('Film Reporter');
    const upload = async (path: string, contentType: string, purpose?: 'post' | 'comment') => {
      const ticket = (
        await api(author).post(path, { contentType, sizeBytes: 5000, purpose }).expect(201)
      ).body;
      ctx.storage.simulateUpload(ticket.key, 5000, contentType);
      return ticket.key as string;
    };
    const imageKey = await upload('/posts/image-upload-url', 'image/jpeg', 'post');
    const videoKey = await upload('/posts/video-upload-url', 'video/mp4');
    const post = (await api(author).post('/posts', { imageKey, videoKey }).expect(201)).body;
    await api(reporter).post(`/posts/${post.id}/report`, { reason: 'harassment' }).expect(201);
    const commentKey = await upload('/posts/image-upload-url', 'image/jpeg', 'comment');
    const comment = (
      await api(author).post(`/posts/${post.id}/comments`, { imageKey: commentKey }).expect(201)
    ).body;
    await api(reporter)
      .post(`/posts/${post.id}/comments/${comment.id}/report`, { reason: 'spam' })
      .expect(201);

    const queue = (await ctx.http().get('/v1/admin/reports').set(moderator.auth).expect(200)).body;
    const mediaOf = (id: string) =>
      queue.items.find((r: { targetId: string }) => r.targetId === id).content.media;
    const link = (key: string) => expect.stringContaining(key);
    expect(mediaOf(post.id)).toEqual([
      { kind: 'image', url: link(imageKey) },
      { kind: 'video', url: link(videoKey) },
    ]);
    expect(mediaOf(comment.id)).toEqual([{ kind: 'image', url: link(commentKey) }]);
  });

  it('taking a post down removes it for everyone and closes every report about it', async () => {
    const author = await person('Spammer');
    const first = await person('First Reporter');
    const second = await person('Second Reporter');
    const post = (await api(author).post('/posts', { body: 'buy followers' }).expect(201)).body;
    await api(first).post(`/posts/${post.id}/report`, { reason: 'spam' }).expect(201);
    await api(second).post(`/posts/${post.id}/report`, { reason: 'scam' }).expect(201);
    const report = await reportFor(post.id);

    await takeDown(report.id).expect(200);

    expect((await api(first).get(`/posts/${post.id}`)).status).toBe(404);
    const reports = await ctx.prisma.report.findMany({ where: { targetId: post.id } });
    expect(reports.map((r) => [r.status, r.handledById])).toEqual([
      ['ACTIONED', moderator.id],
      ['ACTIONED', moderator.id],
    ]);
    const audit = await ctx.prisma.adminAuditLog.findFirstOrThrow({
      where: { entityId: post.id },
    });
    expect(audit).toMatchObject({ action: 'content.take_down', entityType: 'post' });

    expect((await takeDown(report.id)).body.error.code).toBe('already_resolved');
  });

  it('taking a comment down hides it and corrects the post’s comment count', async () => {
    const author = await person('Poster');
    const troll = await person('Troll');
    const post = (await api(author).post('/posts', { body: 'my garden' }).expect(201)).body;
    const comment = (
      await api(troll).post(`/posts/${post.id}/comments`, { body: 'awful' }).expect(201)
    ).body;
    await api(author)
      .post(`/posts/${post.id}/comments/${comment.id}/report`, { reason: 'harassment' })
      .expect(201);

    await takeDown((await reportFor(comment.id)).id).expect(200);

    expect((await api(author).get(`/posts/${post.id}/comments`).expect(200)).body.items).toEqual(
      [],
    );
    expect((await api(author).get(`/posts/${post.id}`).expect(200)).body.commentCount).toBe(0);
  });

  it('taking a comment down works under a plan too', async () => {
    const host = await person('Plan Host');
    const troll = await person('Plan Troll');
    const plan = (
      await api(host)
        .post('/plans', { kind: 'REGULAR', activity: 'walk', title: 'A walk', friendsOnly: false })
        .expect(201)
    ).body;
    const comment = (
      await api(troll).post(`/plans/${plan.id}/comments`, { body: 'awful' }).expect(201)
    ).body;
    await api(host)
      .post(`/plans/${plan.id}/comments/${comment.id}/report`, { reason: 'harassment' })
      .expect(201);

    await takeDown((await reportFor(comment.id)).id).expect(200);

    expect((await api(host).get(`/plans/${plan.id}/comments`).expect(200)).body.items).toEqual([]);
    expect((await api(host).get(`/plans/${plan.id}`).expect(200)).body.commentCount).toBe(0);
  });

  it('taking a plan down cancels it', async () => {
    const author = await person('Dodgy Host');
    const reporter = await person('Wary');
    const plan = (
      await api(author)
        .post('/plans', {
          kind: 'REGULAR',
          activity: 'coffee',
          title: 'Send money first',
          friendsOnly: false,
        })
        .expect(201)
    ).body;
    await api(reporter).post(`/plans/${plan.id}/report`, { reason: 'scam' }).expect(201);

    await takeDown((await reportFor(plan.id)).id).expect(200);

    expect((await api(reporter).get(`/plans/${plan.id}`)).status).toBe(404);
  });

  it('has nothing to take down for a report about a person', async () => {
    const target = await person('Reported Person');
    const reporter = await person('Reporter Two');
    await api(reporter).post(`/users/${target.id}/report`, { reason: 'spam' }).expect(201);
    const report = await reportFor(target.id);
    expect((await takeDown(report.id)).body.error.code).toBe('cannot_take_down');
    expect((await ctx.prisma.report.findUniqueOrThrow({ where: { id: report.id } })).status).toBe(
      'OPEN',
    );
  });

  it('is for admins and moderators only', async () => {
    const author = await person('Someone');
    const reporter = await person('Someone Else');
    const post = (await api(author).post('/posts', { body: 'hello' }).expect(201)).body;
    await api(reporter).post(`/posts/${post.id}/report`, { reason: 'other' }).expect(201);
    const report = await reportFor(post.id);
    expect((await takeDown(report.id, support)).status).toBe(403);
    expect(
      (await ctx.http().post(`/v1/admin/reports/${report.id}/take-down`).set(author.auth)).status,
    ).toBe(401);
  });
});

describe('blocked words', () => {
  const words = (as: TestAdmin, list?: string[]) => {
    const path = '/v1/admin/blocked-words';
    return list
      ? ctx.http().put(path).set(as.auth).send({ words: list })
      : ctx.http().get(path).set(as.auth);
  };

  it('cannot be written where others read them, and can everywhere else', async () => {
    const admin = await createAdmin(ctx, 'ADMIN');
    const writer = await person('Careless Writer');
    expect((await words(moderator).expect(200)).body.words.length).toBeGreaterThan(5);
    await words(admin, ['Pineapple', 'pineapple', 'cold tea*']).expect(200);
    expect((await words(moderator).expect(200)).body.words).toEqual(['cold tea*', 'pineapple']);

    const refused = await api(writer).post('/posts', { body: 'I love PINEAPPLE!' }).expect(422);
    expect(refused.body.error.code).toBe('words_not_allowed');
    const poll = { body: 'Lunch?', poll: { options: ['Soup', 'Cold teas'] } };
    await api(writer).post('/posts', poll).expect(422);
    await ctx.http().patch('/v1/me').set(writer.auth).send({ bio: 'p1neapple fan' }).expect(422);

    const post = (await api(writer).post('/posts', { body: 'Apples it is' }).expect(201)).body;
    await api(writer).post(`/posts/${post.id}/comments`, { body: 'pineapple' }).expect(422);
    // Telling a moderator what somebody wrote must stay possible.
    const other = await person('Attentive Reader');
    const report = { reason: 'other', details: 'They said pineapple' };
    await api(other).post(`/posts/${post.id}/report`, report).expect(201);
  });

  it('are read by moderators and changed by admins only', async () => {
    await words(support).expect(403);
    await words(moderator, ['anything']).expect(403);
  });
});
