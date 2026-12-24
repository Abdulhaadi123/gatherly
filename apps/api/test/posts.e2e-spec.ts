import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { WordsService } from '../src/modules/moderation/words.service.js';
import { seedReferenceData } from '../src/seed/seed.js';
import { type TestUser, activeUser, createAdmin, signUp } from './support/helpers.js';
import { type TestContext, createTestContext } from './support/test-app.js';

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
// Every test reads a feed of its own making.
beforeEach(async () => {
  await ctx.prisma.post.deleteMany();
});

const api = (u: TestUser) => ({
  get: (path: string) => ctx.http().get(`/v1${path}`).set(u.auth),
  post: (path: string, body: object = {}) => ctx.http().post(`/v1${path}`).set(u.auth).send(body),
  put: (path: string, body: object = {}) => ctx.http().put(`/v1${path}`).set(u.auth).send(body),
  patch: (path: string, body: object) => ctx.http().patch(`/v1${path}`).set(u.auth).send(body),
  del: (path: string) => ctx.http().delete(`/v1${path}`).set(u.auth),
});

async function person(name: string, cityIndex = 0): Promise<TestUser> {
  const user = await activeUser(ctx, name);
  await ctx.prisma.user.update({ where: { id: user.id }, data: { cityId: cities[cityIndex]!.id } });
  return user;
}

async function write(author: TestUser, input: object = {}) {
  const res = await api(author).post('/posts', { body: 'Hello from the feed', ...input });
  expect(res.status, JSON.stringify(res.body)).toBe(201);
  return res.body as { id: string; poll: { options: Array<{ id: string }> } | null };
}

async function feedIds(viewer: TestUser, query = ''): Promise<string[]> {
  const res = await api(viewer).get(`/posts${query}`).expect(200);
  return res.body.items.map((p: { id: string }) => p.id);
}

const block = (blocker: TestUser, blocked: TestUser) =>
  ctx.prisma.block.create({ data: { blockerId: blocker.id, blockedId: blocked.id } });

/** An approved circle owned by `owner`, put straight into the database. */
async function circleOf(owner: TestUser, requiresApproval = false): Promise<string> {
  const circle = await ctx.prisma.community.create({
    data: {
      name: `Circle ${randomUUID().slice(0, 8)}`,
      description: 'Test circle',
      category: 'SOCIAL',
      coverKey: 'covers/test.jpg',
      status: 'APPROVED',
      requiresApproval,
      cityId: cities[0]!.id,
      createdById: owner.id,
      memberCount: 1,
      members: { create: { userId: owner.id, role: 'OWNER', status: 'ACTIVE' } },
    },
  });
  return circle.id;
}

describe('the activity feed', () => {
  it('keeps the post the team pinned on top of global posts, once, for whoever may see it', async () => {
    const [far, local, blocker] = [
      await person('Pinned Author', 1),
      await person('Pin Reader'),
      await person('Pin Blocker'),
    ];
    await block(blocker, far);
    const pinned = await write(far, { body: 'Read me first', isGlobal: true });
    const newer = await write(far, { body: 'Newer', isGlobal: true });
    const here = await write(local, { body: 'Only here' });
    const moderator = await createAdmin(ctx, 'MODERATOR');
    const pin = (id: string, value: boolean) =>
      ctx.http().patch(`/v1/admin/posts/${id}/pinned`).set(moderator.auth).send({ pinned: value });

    expect((await pin(here.id, true)).body.error.code).toBe('post_not_found');
    await pin(newer.id, true).expect(200);
    await pin(pinned.id, true).expect(200);
    const listed = await ctx.http().get('/v1/admin/posts').set(moderator.auth).expect(200);
    expect(listed.body.pinned.id).toBe(pinned.id);
    expect(listed.body.items.map((p: { id: string }) => p.id)).toEqual([newer.id, pinned.id]);

    for (const sort of ['latest', 'recommended']) {
      const first = await api(local).get(`/posts?global=true&limit=1&sort=${sort}`).expect(200);
      expect(first.body.items.map((p: { isPinned: boolean }) => p.isPinned)).toEqual([true, false]);
      expect(first.body.items[0].id).toBe(pinned.id);
      const next = await feedIds(
        local,
        `?global=true&limit=1&sort=${sort}&cursor=${first.body.nextCursor}`,
      );
      expect([first.body.items[1].id, ...next].sort()).toEqual([newer.id, here.id].sort());
    }
    // Not in my own city's list, and never past a block.
    expect(await feedIds(local)).toEqual([here.id]);
    expect(await feedIds(blocker, '?global=true')).toEqual([here.id]);

    await pin(pinned.id, false).expect(200);
    expect(await feedIds(local, '?global=true')).toEqual([here.id, newer.id, pinned.id]);
  });

  it('shows my city, and other cities only for global posts with the switch on', async () => {
    const local = await person('Local');
    const far = await person('Far', 1);
    const here = await write(local);
    const farPrivate = await write(far);
    const farGlobal = await write(far, { isGlobal: true });

    expect(await feedIds(local)).toEqual([here.id]);
    expect(await feedIds(local, '?global=true')).toEqual([farGlobal.id, here.id]);
    expect(await feedIds(local, '?global=false')).toEqual([here.id]);
    expect(await feedIds(far)).toEqual([farGlobal.id, farPrivate.id]);
  });

  it('pages newest first with no repeats and no gaps, even if the last post seen is deleted', async () => {
    const author = await person('Prolific');
    const made: string[] = [];
    for (let i = 0; i < 7; i++) made.push((await write(author, { body: `Post ${i}` })).id);

    const first = (await api(author).get('/posts?limit=3').expect(200)).body;
    const seen: string[] = first.items.map((p: { id: string }) => p.id);
    await api(author).del(`/posts/${seen[2]}`).expect(204);

    let cursor: string | null = first.nextCursor;
    for (let guard = 0; cursor && guard < 10; guard++) {
      const page = (await api(author).get(`/posts?limit=3&cursor=${cursor}`).expect(200)).body;
      seen.push(...page.items.map((p: { id: string }) => p.id));
      cursor = page.nextCursor;
    }
    expect(seen).toEqual(made.toReversed());
  });

  it('"Recommended" puts the most liked recent posts first and older ones after them', async () => {
    const author = await person('Ranked');
    const quiet = await write(author, { body: 'quiet' });
    const loved = await write(author, { body: 'loved' });
    const liked = await write(author, { body: 'liked' });
    const old = await write(author, { body: 'old but loved' });
    await ctx.prisma.post.update({ where: { id: loved.id }, data: { likeCount: 9 } });
    await ctx.prisma.post.update({ where: { id: liked.id }, data: { likeCount: 4 } });
    await ctx.prisma.post.update({
      where: { id: old.id },
      data: { likeCount: 99, createdAt: new Date(Date.now() - 60 * 86_400_000) },
    });

    const walked: string[] = [];
    let cursor: string | null = null;
    for (let guard = 0; guard < 10; guard++) {
      const page: { items: Array<{ id: string }>; nextCursor: string | null } = (
        await api(author)
          .get(`/posts?sort=recommended&limit=2${cursor ? `&cursor=${cursor}` : ''}`)
          .expect(200)
      ).body;
      walked.push(...page.items.map((p) => p.id));
      cursor = page.nextCursor;
      if (!cursor) break;
    }
    expect(walked).toEqual([loved.id, liked.id, quiet.id, old.id]);
  });

  it('answers a page with the same number of queries whether it has 2 posts or 15', async () => {
    const viewer = await person('Counter');
    for (let i = 0; i < 2; i++) {
      await write(viewer, { poll: { options: ['Yes', 'No'] } });
    }
    const small = await ctx.countQueries(() => api(viewer).get('/posts').expect(200));
    for (let i = 0; i < 13; i++) {
      await write(viewer, { poll: { options: ['Yes', 'No'] } });
    }
    const large = await ctx.countQueries(() => api(viewer).get('/posts').expect(200));
    expect(large).toBe(small);
  });

  it('hides named posts between people who blocked each other, and posts of suspended people', async () => {
    const viewer = await person('Viewer');
    const iBlocked = await person('I blocked them');
    const blockedMe = await person('They blocked me');
    const suspended = await person('Suspended');
    await write(iBlocked);
    await write(blockedMe);
    await write(suspended);
    await block(viewer, iBlocked);
    await block(blockedMe, viewer);
    await ctx.prisma.user.update({ where: { id: suspended.id }, data: { status: 'SUSPENDED' } });

    expect(await feedIds(viewer)).toEqual([]);
  });

  it('needs sign-in and an approved profile, and refuses a made-up cursor', async () => {
    expect((await ctx.http().get('/v1/posts')).status).toBe(401);
    expect((await api(await signUp(ctx)).get('/posts')).status).toBe(403);
    const res = await api(await person('Curious')).get('/posts?cursor=nonsense');
    expect(res.body.error.code).toBe('invalid_cursor');
  });
});

describe('writing a post', () => {
  it('needs words, a picture or a poll, and keeps to the limits', async () => {
    const author = await person('Writer');
    const status = async (input: object) => (await api(author).post('/posts', input)).status;
    expect(await status({})).toBe(400);
    expect(await status({ body: '   ' })).toBe(400);
    expect(await status({ body: 'x'.repeat(5001) })).toBe(400);
    expect(await status({ poll: { options: ['only one'] } })).toBe(400);
    expect(await status({ poll: { options: ['Same', 'same'] } })).toBe(400);
    expect(await status({ poll: { options: ['a', 'b', 'c', 'd', 'e', 'f', 'g'] } })).toBe(400);
    expect(await status({ poll: { options: ['Tea', 'Coffee'] } })).toBe(201);
  });

  it('attaches a picture only when it was uploaded into the author’s own folder', async () => {
    const author = await person('Photographer');
    const thief = await person('Thief');
    const ticket = (
      await api(author)
        .post('/posts/image-upload-url', {
          purpose: 'post',
          contentType: 'image/jpeg',
          sizeBytes: 5000,
        })
        .expect(201)
    ).body;

    const tooEarly = await api(author).post('/posts', { imageKey: ticket.key });
    expect(tooEarly.body.error.code).toBe('photo_not_uploaded');
    ctx.storage.simulateUpload(ticket.key, 5000, 'image/jpeg');
    const stolen = await api(thief).post('/posts', { imageKey: ticket.key });
    expect(stolen.body.error.code).toBe('invalid_photo_key');
    const ok = await api(author).post('/posts', { imageKey: ticket.key }).expect(201);
    expect(ok.body.imageUrls).toHaveLength(1);
  });

  it('carries one video, with its picture as the poster', async () => {
    const author = await person('Videographer');
    const thief = await person('Thief');
    const ask = (input: object) =>
      api(author).post('/posts/video-upload-url', {
        contentType: 'video/mp4',
        sizeBytes: 4_000_000,
        ...input,
      });
    expect((await ask({ sizeBytes: 90_000_000 })).body.error.code).toBe('video_too_large');
    expect((await ask({ contentType: 'video/x-matroska' })).status).toBe(400);
    const ticket = (await ask({}).expect(201)).body;

    const tooEarly = await api(author).post('/posts', { videoKey: ticket.key });
    expect(tooEarly.body.error.code).toBe('photo_not_uploaded');
    ctx.storage.simulateUpload(ticket.key, 4_000_000, 'video/mp4');
    const stolen = await api(thief).post('/posts', { videoKey: ticket.key });
    expect(stolen.body.error.code).toBe('invalid_photo_key');
    const ok = await api(author).post('/posts', { videoKey: ticket.key }).expect(201);
    expect(ok.body.videoUrl).toContain(ticket.key);
    expect(ok.body.imageUrls).toEqual([]);
  });

  it('never says who uploaded the picture or video of an anonymous post', async () => {
    const author = await person('Shy');
    const reader = await person('Curious');
    const picture = (
      await api(author)
        .post('/posts/image-upload-url', {
          purpose: 'post',
          contentType: 'image/jpeg',
          sizeBytes: 5000,
        })
        .expect(201)
    ).body;
    const video = (
      await api(author)
        .post('/posts/video-upload-url', { contentType: 'video/mp4', sizeBytes: 5000 })
        .expect(201)
    ).body;
    ctx.storage.simulateUpload(picture.key, 5000, 'image/jpeg');
    ctx.storage.simulateUpload(video.key, 5000, 'video/mp4');
    const post = await write(author, {
      isAnonymous: true,
      imageKey: picture.key,
      videoKey: video.key,
    });

    const seen = (await api(reader).get(`/posts/${post.id}`).expect(200)).body;
    expect(seen.imageUrls).toHaveLength(1);
    expect(seen.videoUrl).toBeTruthy();
    expect(JSON.stringify(seen)).not.toContain(author.id);
  });

  it('can be deleted by its author only', async () => {
    const author = await person('Owner');
    const other = await person('Other');
    const post = await write(author);
    expect((await api(other).del(`/posts/${post.id}`)).status).toBe(404);
    await api(author).del(`/posts/${post.id}`).expect(204);
    expect((await api(author).get(`/posts/${post.id}`)).body.error.code).toBe('post_not_found');
    expect((await api(author).del(`/posts/${post.id}`)).status).toBe(404);
  });

  it('can be reworded by its author, and says so', async () => {
    const author = await person('Rewording');
    const other = await person('Reading');
    const post = await write(author, { poll: { options: ['Tea', 'Coffee'] } });
    const path = `/posts/${post.id}`;
    expect((await api(other).get(path)).body.isEdited).toBe(false);
    await api(other).patch(path, { body: 'Not mine' }).expect(404);
    const { body } = await api(author).patch(path, { body: 'Better words' }).expect(200);
    expect(body).toMatchObject({ body: 'Better words', isEdited: true });
    expect(body.poll.options).toHaveLength(2);
    expect((await api(other).get(path)).body).toMatchObject({
      body: 'Better words',
      isEdited: true,
    });
    // The poll is enough on its own; words that are all there is cannot go.
    await api(author).patch(path, { body: '' }).expect(200);
    const words = await write(author);
    await api(author).patch(`/posts/${words.id}`, { body: ' ' }).expect(404);
  });

  it('keeps what it said before, for everybody who may read it', async () => {
    const [author, other, stranger] = [
      await person('Rewriting'),
      await person('Looking Back'),
      await person('Behind A Block'),
    ];
    const post = await write(author, { body: 'First words' });
    const path = `/posts/${post.id}`;
    const said = async () =>
      ((await api(other).get(`${path}/history`).expect(200)).body.items as { body: string }[]).map(
        (version) => version.body,
      );
    expect(await said()).toEqual(['First words']);
    await api(author).patch(path, { body: 'Second words' }).expect(200);
    // Saving without a change is no version.
    await api(author).patch(path, { body: 'Second words' }).expect(200);
    await api(author).patch(path, { body: 'Third words' }).expect(200);
    expect(await said()).toEqual(['First words', 'Second words', 'Third words']);
    const { items } = (await api(other).get(`${path}/history`)).body;
    expect(items[0].writtenAt < items[1].writtenAt && items[1].writtenAt < items[2].writtenAt).toBe(
      true,
    );

    // Two saves at once: both are kept.
    await Promise.all(
      ['Fourth words', 'Fifth words'].map((body) => api(author).patch(path, { body }).expect(200)),
    );
    expect(await said()).toHaveLength(5);

    await block(author, stranger);
    await api(stranger).get(`${path}/history`).expect(404);
  });

  it('stays without its author when people have answered it', async () => {
    const [author, other] = [await person('Leaving'), await person('Answering')];
    ctx.storage.simulateUpload('posts/left.jpg');
    const post = await write(author, { body: 'Who is around?' });
    const path = `/posts/${post.id}`;
    await ctx.prisma.postImage.create({
      data: { postId: post.id, key: 'posts/left.jpg', position: 0 },
    });
    await api(author).patch(path, { body: 'Who is around tonight?' }).expect(200);
    await api(other).post(`${path}/comments`, { body: 'I am' }).expect(201);
    await api(author).del(path).expect(204);

    for (const viewer of [author, other]) {
      const { body } = await api(viewer).get(path).expect(200);
      expect(body).toMatchObject({
        body: 'Who is around tonight?',
        author: null,
        isMine: false,
        isLeft: true,
        isAnonymous: true,
        isEdited: false,
        imageUrls: [],
        commentCount: 1,
      });
      expect(JSON.stringify(body)).not.toContain(author.id);
    }
    expect((await api(other).get(`${path}/history`)).body.items).toHaveLength(1);
    // It is nobody's now: not in their list, not theirs to change, and they hear no more of it.
    expect((await api(author).get('/posts/mine').expect(200)).body.items).toEqual([]);
    await api(author).patch(path, { body: 'Still me' }).expect(404);
    await api(author).del(path).expect(404);
    const told = () =>
      ctx.prisma.notification.count({ where: { userId: author.id, type: 'post_comment' } });
    const before = await told();
    await api(other).post(`${path}/comments`, { body: 'Anyone else?' }).expect(201);
    expect(await told()).toBe(before);
  });

  it('can be taken down by whoever runs its circle, and by no other member', async () => {
    const [owner, author, member] = [
      await person('Circle Owner'),
      await person('Circle Author'),
      await person('Circle Member'),
    ];
    const circleId = await circleOf(owner);
    for (const one of [author, member])
      await api(one).post(`/circles/${circleId}/join`).expect(200);
    const post = await write(author, { circleId });
    await api(member).del(`/posts/${post.id}`).expect(404);
    await api(owner).patch(`/posts/${post.id}`, { body: 'Other words' }).expect(404);
    await api(owner).del(`/posts/${post.id}`).expect(204);
    const outside = await write(author);
    await api(owner).del(`/posts/${outside.id}`).expect(404);
  });

  it('marks someone approved in the last two weeks as new here', async () => {
    const fresh = await person('Fresh');
    const settled = await person('Settled');
    await ctx.prisma.user.update({
      where: { id: settled.id },
      data: { approvedAt: new Date(Date.now() - 90 * 86_400_000) },
    });
    const a = await write(fresh);
    const b = await write(settled);
    expect((await api(fresh).get(`/posts/${a.id}`).expect(200)).body.author.isNew).toBe(true);
    expect((await api(fresh).get(`/posts/${b.id}`).expect(200)).body.author.isNew).toBe(false);
  });
});

describe('anonymous posts', () => {
  it('hide the author from everyone else, everywhere the post appears', async () => {
    const author = await person('Secret Keeper');
    const reader = await person('Reader');
    const post = await write(author, { isAnonymous: true });

    const listed = (await api(reader).get('/posts').expect(200)).body.items[0];
    const opened = (await api(reader).get(`/posts/${post.id}`).expect(200)).body;
    for (const seen of [listed, opened]) {
      expect(seen).toMatchObject({ isAnonymous: true, isMine: false, author: null });
      expect(JSON.stringify(seen)).not.toContain(author.id);
      expect(JSON.stringify(seen)).not.toContain('Secret Keeper');
    }
    const mine = (await api(author).get(`/posts/${post.id}`).expect(200)).body;
    expect(mine).toMatchObject({ isMine: true, author: { id: author.id } });
  });

  it('stay visible after a block, so blocking cannot be used to find out who wrote them', async () => {
    const author = await person('Masked');
    const detective = await person('Detective');
    const post = await write(author, { isAnonymous: true });
    await block(detective, author);
    expect(await feedIds(detective)).toEqual([post.id]);
    await api(detective).get(`/posts/${post.id}`).expect(200);
    await api(detective).put(`/posts/${post.id}/like`).expect(200);
  });
});

describe('likes', () => {
  it('count once per person, however often they tap, and come off again', async () => {
    const author = await person('Liked');
    const fan = await person('Fan');
    const post = await write(author);

    expect((await api(fan).put(`/posts/${post.id}/like`).expect(200)).body).toEqual({
      likeCount: 1,
      likedByMe: true,
    });
    expect((await api(fan).put(`/posts/${post.id}/like`).expect(200)).body.likeCount).toBe(1);
    expect((await api(fan).get(`/posts/${post.id}`).expect(200)).body.likedByMe).toBe(true);
    expect((await api(fan).del(`/posts/${post.id}/like`).expect(200)).body).toEqual({
      likeCount: 0,
      likedByMe: false,
    });
    expect((await api(fan).del(`/posts/${post.id}/like`).expect(200)).body.likeCount).toBe(0);
  });

  it('keep the count exact when many arrive at the same moment', async () => {
    const author = await person('Viral');
    const post = await write(author);
    const fans = await Promise.all(Array.from({ length: 8 }, (_, i) => person(`Fan ${i}`)));
    await Promise.all([
      ...fans.map((fan) => api(fan).put(`/posts/${post.id}/like`)),
      ...Array.from({ length: 5 }, () => api(fans[0]!).put(`/posts/${post.id}/like`)),
    ]);
    expect((await api(author).get(`/posts/${post.id}`).expect(200)).body.likeCount).toBe(8);
    expect(await ctx.prisma.postLike.count({ where: { postId: post.id } })).toBe(8);
  });

  it('list who liked, without people the viewer has a block with', async () => {
    const author = await person('Listed');
    const friendly = await person('Friendly');
    const hidden = await person('Hidden');
    const post = await write(author);
    await api(friendly).put(`/posts/${post.id}/like`).expect(200);
    await api(hidden).put(`/posts/${post.id}/like`).expect(200);
    await block(author, hidden);

    const likers = (await api(author).get(`/posts/${post.id}/likes`).expect(200)).body;
    expect(likers.items.map((p: { id: string }) => p.id)).toEqual([friendly.id]);
  });
});

describe('polls', () => {
  it('take one vote per person on a single-choice poll, which can be moved or taken back', async () => {
    const author = await person('Pollster');
    const voter = await person('Voter');
    const post = await write(author, { poll: { options: ['Chai', 'Coffee'] } });
    const [chai, coffee] = post.poll!.options.map((o) => o.id);
    const vote = (ids: string[]) =>
      api(voter).put(`/posts/${post.id}/poll-vote`, { optionIds: ids });

    const counts = (body: { options: Array<{ voteCount: number }> }) =>
      body.options.map((o) => o.voteCount);
    expect(counts((await vote([chai!]).expect(200)).body)).toEqual([1, 0]);
    expect(counts((await vote([coffee!]).expect(200)).body)).toEqual([0, 1]);
    expect((await vote([chai!, coffee!])).body.error.code).toBe('invalid_vote');
    expect((await vote([randomUUID()])).body.error.code).toBe('invalid_vote');
    const seen = (await api(voter).get(`/posts/${post.id}`).expect(200)).body.poll;
    expect(seen.options.map((o: { votedByMe: boolean }) => o.votedByMe)).toEqual([false, true]);
    expect(counts((await vote([]).expect(200)).body)).toEqual([0, 0]);
  });

  it('allow several choices when the author says so', async () => {
    const author = await person('Multi');
    const post = await write(author, {
      poll: { allowMultiple: true, options: ['Fri', 'Sat', 'Sun'] },
    });
    const [fri, , sun] = post.poll!.options.map((o) => o.id);
    const res = await api(author)
      .put(`/posts/${post.id}/poll-vote`, { optionIds: [fri, sun] })
      .expect(200);
    expect(res.body.totalVotes).toBe(2);
  });

  it('keep the counters equal to the votes when people vote and re-vote at once', async () => {
    const author = await person('Race');
    const post = await write(author, { poll: { options: ['A', 'B'] } });
    const [a, b] = post.poll!.options.map((o) => o.id);
    const voters = await Promise.all(Array.from({ length: 6 }, (_, i) => person(`Voter ${i}`)));
    await Promise.all(
      voters.flatMap((v) => [
        api(v).put(`/posts/${post.id}/poll-vote`, { optionIds: [a] }),
        api(v).put(`/posts/${post.id}/poll-vote`, { optionIds: [b] }),
      ]),
    );
    const options = await ctx.prisma.pollOption.findMany({
      where: { poll: { postId: post.id } },
      select: { voteCount: true, _count: { select: { votes: true } } },
    });
    expect(options.map((o) => o.voteCount)).toEqual(options.map((o) => o._count.votes));
    expect(options.reduce((sum, o) => sum + o.voteCount, 0)).toBe(6);
  });

  it('answer poll_not_found on a post without one', async () => {
    const author = await person('No Poll');
    const post = await write(author);
    const res = await api(author).put(`/posts/${post.id}/poll-vote`, { optionIds: [] });
    expect(res.body.error.code).toBe('poll_not_found');
  });
});

describe('comments', () => {
  it('are listed oldest first, a page at a time, and keep the post’s count right', async () => {
    const author = await person('Host');
    const guest = await person('Guest');
    const post = await write(author);
    const made: string[] = [];
    for (let i = 0; i < 5; i++)
      made.push(
        (
          await api(guest)
            .post(`/posts/${post.id}/comments`, { body: `c${i}` })
            .expect(201)
        ).body.id,
      );

    const seen: string[] = [];
    let cursor: string | null = null;
    for (let guard = 0; guard < 10; guard++) {
      const page: { items: Array<{ id: string }>; nextCursor: string | null } = (
        await api(author)
          .get(`/posts/${post.id}/comments?limit=2${cursor ? `&cursor=${cursor}` : ''}`)
          .expect(200)
      ).body;
      seen.push(...page.items.map((c) => c.id));
      cursor = page.nextCursor;
      if (!cursor) break;
    }
    expect(seen).toEqual(made);

    expect((await api(author).del(`/posts/${post.id}/comments/${made[0]}`)).status).toBe(404);
    await api(guest).del(`/posts/${post.id}/comments/${made[0]}`).expect(204);
    expect((await api(guest).del(`/posts/${post.id}/comments/${made[0]}`)).status).toBe(404);
    expect((await api(author).get(`/posts/${post.id}`).expect(200)).body.commentCount).toBe(4);
  });

  it('need words or a picture', async () => {
    const author = await person('Empty');
    const post = await write(author);
    expect((await api(author).post(`/posts/${post.id}/comments`, { body: '  ' })).status).toBe(400);
    const ticket = (
      await api(author)
        .post('/posts/image-upload-url', {
          purpose: 'comment',
          contentType: 'image/png',
          sizeBytes: 900,
        })
        .expect(201)
    ).body;
    ctx.storage.simulateUpload(ticket.key, 900, 'image/png');
    const res = await api(author)
      .post(`/posts/${post.id}/comments`, { imageKey: ticket.key })
      .expect(201);
    expect(res.body.imageUrl).toContain('http');
  });

  it('tell the author who commented, or only that someone did when the comment is anonymous', async () => {
    const author = await person('Notified');
    const named = await person('Named Guest');
    const shy = await person('Shy Guest');
    const post = await write(author);
    await api(named).post(`/posts/${post.id}/comments`, { body: 'hi' }).expect(201);
    await api(shy)
      .post(`/posts/${post.id}/comments`, { body: 'psst', isAnonymous: true })
      .expect(201);
    await api(author).post(`/posts/${post.id}/comments`, { body: 'my own' }).expect(201);

    const notes = (await api(author).get('/notifications').expect(200)).body.items;
    expect(notes).toHaveLength(2);
    expect(notes[0]).toMatchObject({
      type: 'post_comment_anonymous',
      data: { route: `/posts/${post.id}` },
    });
    expect(JSON.stringify(notes[0])).not.toContain('Shy');
    expect(notes[1]).toMatchObject({ type: 'post_comment', data: { person: 'Named Guest' } });

    const listed = (await api(author).get(`/posts/${post.id}/comments`).expect(200)).body.items;
    const hidden = listed.find((c: { body: string }) => c.body === 'psst');
    expect(hidden).toMatchObject({ author: null, isMine: false, isAnonymous: true });
  });

  it('hide named comments across a block but keep anonymous ones', async () => {
    const author = await person('Board');
    const viewer = await person('Sees Less');
    const other = await person('Blocked Voice');
    const post = await write(author);
    await api(other).post(`/posts/${post.id}/comments`, { body: 'named' }).expect(201);
    await api(other)
      .post(`/posts/${post.id}/comments`, { body: 'unnamed', isAnonymous: true })
      .expect(201);
    await block(viewer, other);
    const listed = (await api(viewer).get(`/posts/${post.id}/comments`).expect(200)).body.items;
    expect(listed.map((c: { body: string }) => c.body)).toEqual(['unnamed']);
  });
});

describe('replies and likes on comments', () => {
  const comment = async (who: TestUser, postId: string, body: string, parentId?: string) =>
    (await api(who).post(`/posts/${postId}/comments`, { body, parentId }).expect(201)).body as {
      id: string;
      parentId: string | null;
    };
  const bodies = async (who: TestUser, postId: string, query = '') =>
    (await api(who).get(`/posts/${postId}/comments${query}`).expect(200)).body.items.map(
      (c: { body: string }) => c.body,
    );
  const countOf = async (who: TestUser, postId: string) =>
    (await api(who).get(`/posts/${postId}`).expect(200)).body.commentCount;

  it('keeps replies under their comment, one level deep, and removes them with it', async () => {
    const author = await person('Thread Host');
    const guest = await person('Thread Guest');
    const post = await write(author);
    const top = await comment(guest, post.id, 'top');
    const reply = await comment(author, post.id, 'reply', top.id);
    const deeper = await comment(guest, post.id, 'reply to the reply', reply.id);
    expect(reply.parentId).toBe(top.id);
    expect(deeper.parentId).toBe(top.id);

    const listed = (await api(author).get(`/posts/${post.id}/comments`).expect(200)).body.items;
    expect(listed).toHaveLength(1);
    expect(listed[0]).toMatchObject({ body: 'top', replyCount: 2, parentId: null });
    expect(await bodies(author, post.id, `?parentId=${top.id}`)).toEqual([
      'reply',
      'reply to the reply',
    ]);
    expect(await countOf(author, post.id)).toBe(3);

    await api(guest).del(`/posts/${post.id}/comments/${top.id}`).expect(204);
    expect(await countOf(author, post.id)).toBe(0);
    expect(await bodies(author, post.id, `?parentId=${top.id}`)).toEqual([]);
    const late = await api(author).post(`/posts/${post.id}/comments`, {
      body: 'too late',
      parentId: top.id,
    });
    expect(late.status).toBe(404);
  });

  it('will not attach a reply to a comment on another post', async () => {
    const author = await person('Two Posts');
    const first = await write(author);
    const second = await write(author);
    const top = await comment(author, first.id, 'on the first');
    const res = await api(author).post(`/posts/${second.id}/comments`, {
      body: 'stray',
      parentId: top.id,
    });
    expect(res.status).toBe(404);
    expect((await api(author).put(`/posts/${second.id}/comments/${top.id}/like`)).status).toBe(404);
  });

  it('counts a like once per person and lets it be taken back', async () => {
    const author = await person('Liked Host');
    const fan = await person('Comment Fan');
    const post = await write(author);
    const top = await comment(author, post.id, 'like me');
    const path = `/posts/${post.id}/comments/${top.id}/like`;
    await Promise.all([api(fan).put(path), api(fan).put(path), api(author).put(path)]);
    const seen = (await api(fan).get(`/posts/${post.id}/comments`).expect(200)).body.items[0];
    expect(seen).toMatchObject({ likeCount: 2, likedByMe: true });
    expect((await api(fan).del(path).expect(200)).body).toEqual({ likeCount: 1, likedByMe: false });
    expect((await api(fan).del(path).expect(200)).body).toEqual({ likeCount: 1, likedByMe: false });
  });

  it('does not count or show replies across a block, and refuses likes there too', async () => {
    const author = await person('Calm Host');
    const viewer = await person('Calm Viewer');
    const other = await person('Calm Other');
    const post = await write(author);
    const top = await comment(author, post.id, 'top');
    const theirs = await comment(other, post.id, 'theirs', top.id);
    await block(viewer, other);
    const listed = (await api(viewer).get(`/posts/${post.id}/comments`).expect(200)).body.items;
    expect(listed[0]).toMatchObject({ replyCount: 0 });
    expect(await bodies(viewer, post.id, `?parentId=${top.id}`)).toEqual([]);
    expect((await api(viewer).put(`/posts/${post.id}/comments/${theirs.id}/like`)).status).toBe(
      404,
    );
  });

  it('tells the person who was answered, and the post author once', async () => {
    const author = await person('Told Host');
    const first = await person('Told First');
    const second = await person('Told Second');
    const post = await write(author);
    const top = await comment(first, post.id, 'top');
    await comment(second, post.id, 'answer', top.id);
    await comment(author, post.id, 'mine');
    const types = async (who: TestUser) =>
      (await api(who).get('/notifications').expect(200)).body.items.map(
        (n: { type: string }) => n.type,
      );
    expect(await types(first)).toEqual(['post_reply']);
    expect(await types(author)).toEqual(['post_comment', 'post_comment']);

    const own = await comment(author, post.id, 'from the host');
    await comment(second, post.id, 'to the host', own.id);
    expect((await types(author))[0]).toBe('post_reply');
    expect(await types(author)).toHaveLength(3);
  });

  it('lists a page with the same number of queries whether it has 2 comments or 12', async () => {
    const author = await person('Comment Counter');
    const post = await write(author);
    const list = () => api(author).get(`/posts/${post.id}/comments`).expect(200);
    for (let i = 0; i < 2; i++) await comment(author, post.id, `a${i}`);
    const small = await ctx.countQueries(list);
    for (let i = 0; i < 10; i++) await comment(author, post.id, `b${i}`);
    expect(await ctx.countQueries(list)).toBe(small);
  });
});

describe('posts inside a circle', () => {
  it('can be read before joining an open circle, but only written by members', async () => {
    const owner = await person('Circle Owner');
    const outsider = await person('Outsider');
    const circleId = await circleOf(owner);
    const post = await write(owner, { circleId, isGlobal: true });

    expect(await feedIds(owner, `?circleId=${circleId}`)).toEqual([post.id]);
    expect(await feedIds(outsider, `?circleId=${circleId}`)).toEqual([post.id]);
    const refused = await api(outsider).post('/posts', { body: 'let me in', circleId });
    expect(refused.status).toBe(403);
    expect(refused.body.error.code).toBe('not_a_member');
    expect((await api(owner).get(`/posts/${post.id}`).expect(200)).body).toMatchObject({
      isGlobal: false,
      circle: { id: circleId },
    });
  });

  it('reach the home feed from open circles nearby and from every circle I am in', async () => {
    const owner = await person('Feed Circle Owner');
    const neighbour = await person('Neighbour');
    const far = await person('Far Member', 1);
    const open = await circleOf(owner);
    const closed = await circleOf(owner, true);
    const inOpen = await write(owner, { circleId: open });
    const inClosed = await write(owner, { circleId: closed });

    // Both of its owner's, each once although they come from the city and from the circle.
    expect(await feedIds(owner)).toEqual([inClosed.id, inOpen.id]);
    expect(await feedIds(neighbour)).toEqual([inOpen.id]);
    expect(await feedIds(far)).toEqual([]);

    await ctx.prisma.communityMember.create({
      data: { communityId: closed, userId: far.id, status: 'ACTIVE' },
    });
    expect(await feedIds(far)).toEqual([inClosed.id]);
    await ctx.prisma.communityMember.updateMany({
      where: { communityId: { in: [open, closed] }, userId: { not: owner.id } },
      data: { status: 'BANNED' },
    });
    await ctx.prisma.communityMember.create({
      data: { communityId: open, userId: neighbour.id, status: 'BANNED' },
    });
    expect(await feedIds(far)).toEqual([]);
    expect(await feedIds(neighbour)).toEqual([]);
  });

  it('are paged together with the rest of the feed, without repeats or gaps', async () => {
    const me = await person('Mixed Feed');
    const far = await person('Mixed Far', 1);
    const circleId = await circleOf(me);
    const made: string[] = [];
    for (let i = 0; i < 3; i++) {
      made.push((await write(me, { body: `city ${i}` })).id);
      made.push((await write(me, { body: `circle ${i}`, circleId })).id);
      made.push((await write(far, { body: `global ${i}`, isGlobal: true })).id);
    }
    await ctx.prisma.post.update({ where: { id: made[4]! }, data: { likeCount: 7 } });

    const walk = async (sort: string) => {
      const seen: string[] = [];
      let cursor: string | null = '';
      for (let guard = 0; cursor !== null && guard < 10; guard++) {
        const query: string = `sort=${sort}&global=true&limit=2${cursor ? `&cursor=${cursor}` : ''}`;
        const page = (await api(me).get(`/posts?${query}`).expect(200)).body;
        seen.push(...page.items.map((p: { id: string }) => p.id));
        cursor = page.nextCursor;
      }
      return seen;
    };
    expect(await walk('latest')).toEqual(made.toReversed());
    expect(await walk('recommended')).toEqual([
      made[4],
      ...made.toReversed().filter((postId) => postId !== made[4]),
    ]);
  });

  it('lists my own comments, newest first, and drops those on a removed post', async () => {
    const writer = await person('Commenter');
    const other = await person('Post Owner');
    const kept = await write(other, { body: 'keep me' });
    const gone = await write(other, { body: 'remove me' });
    await api(writer).post(`/posts/${kept.id}/comments`, { body: 'first' }).expect(201);
    await api(writer).post(`/posts/${gone.id}/comments`, { body: 'lost' }).expect(201);
    await api(writer)
      .post(`/posts/${kept.id}/comments`, { body: 'second', isAnonymous: true })
      .expect(201);
    await ctx.prisma.post.update({ where: { id: gone.id }, data: { deletedAt: new Date() } });

    const first = (await api(writer).get('/posts/comments/mine?limit=1').expect(200)).body;
    expect(first.items).toMatchObject([{ body: 'second', snippet: 'keep me', planId: null }]);
    const rest = (
      await api(writer).get(`/posts/comments/mine?cursor=${first.nextCursor}`).expect(200)
    ).body;
    expect(rest.items.map((c: { body: string }) => c.body)).toEqual(['first']);
    expect(rest.nextCursor).toBeNull();
  });

  it('are listed apart from feed posts in my own content', async () => {
    const owner = await person('Sorter');
    const circleId = await circleOf(owner);
    const inCircle = await write(owner, { circleId });
    const onFeed = await write(owner);
    const mine = async (query = '') => {
      const page = (await api(owner).get(`/posts/mine${query}`).expect(200)).body;
      return page.items.map((p: { id: string }) => p.id) as string[];
    };

    expect(await mine()).toEqual([onFeed.id, inCircle.id]);
    expect(await mine('?in=circle')).toEqual([inCircle.id]);
    expect(await mine('?in=feed')).toEqual([onFeed.id]);
    expect((await api(owner).get('/posts/mine?in=elsewhere')).status).toBe(400);
  });

  it('are for members only when the circle asks people to request to join', async () => {
    const owner = await person('Private Owner');
    const outsider = await person('Peeker');
    const circleId = await circleOf(owner, true);
    const post = await write(owner, { circleId });

    for (const res of [
      await api(outsider).get(`/posts?circleId=${circleId}`),
      await api(outsider).get(`/posts/${post.id}`),
      await api(outsider).get(`/posts/${post.id}/comments`),
      await api(outsider).put(`/posts/${post.id}/like`),
    ]) {
      expect(res.status).toBe(403);
      expect(res.body.error.code).toBe('members_only');
    }
    await ctx.prisma.communityMember.create({
      data: { communityId: circleId, userId: outsider.id, status: 'ACTIVE' },
    });
    expect(await feedIds(outsider, `?circleId=${circleId}`)).toEqual([post.id]);
  });

  it('are closed to someone banned from the circle, and gone when the circle is taken down', async () => {
    const owner = await person('Strict Owner');
    const banned = await person('Banned');
    const circleId = await circleOf(owner);
    const post = await write(owner, { circleId });
    await ctx.prisma.communityMember.create({
      data: { communityId: circleId, userId: banned.id, status: 'BANNED' },
    });
    expect((await api(banned).get(`/posts?circleId=${circleId}`)).status).toBe(403);
    await ctx.prisma.community.update({ where: { id: circleId }, data: { status: 'ARCHIVED' } });
    expect((await api(owner).get(`/posts/${post.id}`)).status).toBe(404);
  });
});

describe('reports', () => {
  it('put posts and comments into the moderators’ queue, once per person', async () => {
    const author = await person('Spammer');
    const reporter = await person('Reporter');
    const post = await write(author);
    const comment = (
      await api(author).post(`/posts/${post.id}/comments`, { body: 'buy now' }).expect(201)
    ).body;

    await api(reporter).post(`/posts/${post.id}/report`, { reason: 'spam' }).expect(201);
    const again = await api(reporter).post(`/posts/${post.id}/report`, { reason: 'spam' });
    expect(again.body.error.code).toBe('already_reported');
    await api(reporter)
      .post(`/posts/${post.id}/comments/${comment.id}/report`, { reason: 'scam' })
      .expect(201);
    const own = await api(author).post(`/posts/${post.id}/report`, { reason: 'spam' });
    expect(own.body.error.code).toBe('cannot_report_self');

    const moderator = await createAdmin(ctx, 'MODERATOR');
    const queue = (await ctx.http().get('/v1/admin/reports').set(moderator.auth).expect(200)).body;
    expect(queue.items.map((r: { targetType: string }) => r.targetType).sort()).toEqual([
      'COMMENT',
      'POST',
    ]);
  });
});

describe('links', () => {
  const link = async (viewer: TestUser, id: string) =>
    (await api(viewer).get(`/posts/${id}`).expect(200)).body.linkPreview;

  it('puts a card under a post with a link', async () => {
    const author = await person('Linker');
    ctx.webPages.set(
      'https://club.example/tea',
      '<meta property="og:title" content="Tea club"><meta name="description" content="Sundays">',
    );
    const { id } = await write(author, { body: 'Come along: https://club.example/tea!' });
    await expect
      .poll(() => link(author, id))
      .toEqual({
        url: 'https://club.example/tea',
        host: 'club.example',
        title: 'Tea club',
        description: 'Sundays',
      });
  });

  it('leaves it out when the page says something we do not allow, or nothing', async () => {
    const author = await person('Linker two');
    await ctx.prisma.appSetting.upsert({
      where: { key: 'blocked_words' },
      create: { key: 'blocked_words', value: ['pineapple'] },
      update: { value: ['pineapple'] },
    });
    ctx.app.get(WordsService).forget();
    ctx.webPages.set('https://bad.example/', '<title>Pineapple party</title>');
    ctx.webPages.set('https://good.example/', '<title>Good party</title>');
    const bad = await write(author, { body: 'https://bad.example/' });
    const gone = await write(author, { body: 'https://nowhere.example/' });
    const good = await write(author, { body: 'https://good.example/' });
    await expect.poll(async () => (await link(author, good.id))?.title).toBe('Good party');
    expect(await link(author, bad.id)).toBeNull();
    expect(await link(author, gone.id)).toBeNull();
  });
});
