import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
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

  it('can be deleted by its author only', async () => {
    const author = await person('Owner');
    const other = await person('Other');
    const post = await write(author);
    expect((await api(other).del(`/posts/${post.id}`)).status).toBe(404);
    await api(author).del(`/posts/${post.id}`).expect(204);
    expect((await api(author).get(`/posts/${post.id}`)).body.error.code).toBe('post_not_found');
    expect((await api(author).del(`/posts/${post.id}`)).status).toBe(404);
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
  it('stay out of the activity feed and can only be written by members', async () => {
    const owner = await person('Circle Owner');
    const outsider = await person('Outsider');
    const circleId = await circleOf(owner);
    const post = await write(owner, { circleId, isGlobal: true });

    expect(await feedIds(owner)).toEqual([]);
    expect(await feedIds(owner, `?circleId=${circleId}`)).toEqual([post.id]);
    // An open circle can be read before joining, but not written to.
    expect(await feedIds(outsider, `?circleId=${circleId}`)).toEqual([post.id]);
    const refused = await api(outsider).post('/posts', { body: 'let me in', circleId });
    expect(refused.status).toBe(403);
    expect(refused.body.error.code).toBe('not_a_member');
    expect((await api(owner).get(`/posts/${post.id}`).expect(200)).body).toMatchObject({
      isGlobal: false,
      circle: { id: circleId },
    });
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
