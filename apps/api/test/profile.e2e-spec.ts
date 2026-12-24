import sharp from 'sharp';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { UserSummaryService } from '../src/modules/directory/user-summary.service.js';
import { seedReferenceData } from '../src/seed/seed.js';
import { type TestUser, activate, signUp } from './support/helpers.js';
import { type TestContext, createTestContext } from './support/test-app.js';

let ctx: TestContext;
let city: { id: string };
let skills: Array<{ id: string; slug: string }>;
let questions: Array<{ id: string }>;
let interests: Array<{ id: string }>;

beforeAll(async () => {
  ctx = await createTestContext();
  await seedReferenceData(ctx.prisma);
  city = (await ctx.http().get('/v1/cities').expect(200)).body[0];
  skills = (await ctx.http().get('/v1/skills').expect(200)).body;
  questions = (await ctx.http().get('/v1/prompts').expect(200)).body;
  interests = (await ctx.http().get('/v1/interests').expect(200)).body;
});
afterAll(async () => {
  await ctx.close();
});

const me = (user: TestUser) => ctx.http().get('/v1/me').set(user.auth);
const patch = (user: TestUser, body: object) =>
  ctx.http().patch('/v1/me').set(user.auth).send(body);

/** Plays the phone: asks for an upload slot, "uploads" to storage, registers the photo. */
async function addPhoto(user: TestUser, contentType = 'image/jpeg') {
  const ticket = (
    await ctx
      .http()
      .post('/v1/me/photos/upload-url')
      .set(user.auth)
      .send({ contentType, sizeBytes: 300_000 })
      .expect(201)
  ).body;
  ctx.storage.simulateUpload(ticket.key, 300_000, contentType);
  return ctx.http().post('/v1/me/photos').set(user.auth).send({ key: ticket.key }).expect(201);
}

describe('reference data', () => {
  it('serves cities, skills, questions and interests publicly, cacheable, in the requested language', async () => {
    const res = await ctx.http().get('/v1/cities').expect(200);
    expect(res.headers['cache-control']).toBe('public, max-age=3600');
    expect(res.body[0]).toMatchObject({ name: expect.any(String), country: 'PK' });

    const ar = (await ctx.http().get('/v1/skills?lang=ar').expect(200)).body;
    expect(ar.find((s: { slug: string }) => s.slug === 'photography').name).toBe('التصوير');
    expect(skills.length).toBeGreaterThan(20);
    expect(questions).toHaveLength(20);
    expect(interests.length).toBeGreaterThan(10);
    await ctx.http().get('/v1/skills?lang=fr').expect(400);
  });

  it('seeding twice changes nothing (idempotent)', async () => {
    const before = await ctx.prisma.skill.count();
    await seedReferenceData(ctx.prisma);
    expect(await ctx.prisma.skill.count()).toBe(before);
    expect(await ctx.prisma.promptQuestion.count()).toBe(20);
  });
});

describe('my profile', () => {
  it('is available to a person whose profile is still waiting for approval', async () => {
    const user = await signUp(ctx, { displayName: 'Sara Ahmed' });
    const res = await me(user).expect(200);
    expect(res.body).toMatchObject({
      displayName: 'Sara Ahmed',
      status: 'PENDING_APPROVAL',
      photos: [],
      completion: { percent: 0, nextStep: 'add_photo' },
      city: null,
      dateOfBirth: null,
    });
  });

  it('needs a sign-in', async () => {
    await ctx.http().get('/v1/me').expect(401);
  });

  it('edits the profile and keeps the completion % in step', async () => {
    const user = await signUp(ctx);
    const res = await patch(user, {
      bio: '  Coffee and board games.  ',
      university: 'BZU',
      workplace: '',
      cityId: city.id,
      dateOfBirth: '1999-05-20',
      gender: 'FEMALE',
    }).expect(200);

    expect(res.body).toMatchObject({
      bio: 'Coffee and board games.',
      university: 'BZU',
      workplace: null,
      gender: 'FEMALE',
    });
    expect(res.body.city.id).toBe(city.id);
    expect(res.body.ageRange).toMatch(/^\d{2}-\d{2}$/);
    expect(res.body.completion.percent).toBe(10 + 10 + 15 + 5);
    expect(
      (await ctx.prisma.user.findUniqueOrThrow({ where: { id: user.id } })).profileCompletion,
    ).toBe(40);
  });

  it('ignores fields a client must never set (status, tier, email)', async () => {
    const user = await signUp(ctx);
    await patch(user, {
      status: 'ACTIVE',
      tier: 5,
      email: 'x@y.com',
      bio: 'ok',
    }).expect(200);
    const row = await ctx.prisma.user.findUniqueOrThrow({ where: { id: user.id } });
    expect(row).toMatchObject({
      status: 'PENDING_APPROVAL',
      tier: 1,
      displayName: 'Test User',
      bio: 'ok',
    });
  });

  it('lets a name be corrected during sign-up, and not once it is sent for review', async () => {
    const user = await signUp(ctx);
    const res = await patch(user, { displayName: '  Sana   Khan ' }).expect(200);
    expect(res.body.displayName).toBe('Sana Khan');
    await patch(user, { displayName: 'S' }).expect(400);

    await ctx.prisma.user.update({
      where: { id: user.id },
      data: { onboardingCompletedAt: new Date() },
    });
    expect((await patch(user, { displayName: 'Other Name' }).expect(409)).body.error.code).toBe(
      'name_locked',
    );
    await patch(user, { displayName: 'Sana Khan', bio: 'the same name is fine' }).expect(200);

    const member = await signUp(ctx);
    await activate(ctx, member);
    await patch(member, { displayName: 'Other Name' }).expect(409);
  });

  it('enforces the 18+ rule on the birthday', async () => {
    const user = await signUp(ctx);
    const seventeen = new Date();
    seventeen.setUTCFullYear(seventeen.getUTCFullYear() - 17);
    const res = await patch(user, { dateOfBirth: seventeen.toISOString().slice(0, 10) }).expect(
      400,
    );
    expect(res.body.error.code).toBe('validation_failed');
    await patch(user, { dateOfBirth: '1850-01-01' }).expect(400);
  });

  it('sets birthday and gender once; afterwards they are locked', async () => {
    const user = await signUp(ctx);
    await patch(user, { dateOfBirth: '1998-01-10', gender: 'MALE' }).expect(200);
    expect((await patch(user, { dateOfBirth: '2000-01-10' }).expect(409)).body.error.code).toBe(
      'birthday_locked',
    );
    expect((await patch(user, { gender: 'FEMALE' }).expect(409)).body.error.code).toBe(
      'gender_locked',
    );
    await patch(user, { gender: 'MALE', bio: 'same gender again is fine' }).expect(200);
  });

  it('rejects an unknown city and over-long text', async () => {
    const user = await signUp(ctx);
    expect(
      (await patch(user, { cityId: '00000000-0000-7000-8000-000000000000' }).expect(400)).body.error
        .code,
    ).toBe('unknown_city');
    await patch(user, { bio: 'x'.repeat(501) }).expect(400);
  });
});

describe('skills, interests and conversation starters', () => {
  it('replaces teach/learn lists, in order, and reports them with localised names', async () => {
    const user = await signUp(ctx, { language: 'ar' });
    const [a, b, c] = skills;
    const res = await ctx
      .http()
      .put('/v1/me/skills')
      .set(user.auth)
      .send({ teach: [a!.id, b!.id], learn: [c!.id] })
      .expect(200);
    expect(res.body.teach.map((s: { id: string }) => s.id)).toEqual([a!.id, b!.id]);
    expect(res.body.learn).toHaveLength(1);
    expect(res.body.teach[0].name).not.toBe(a!.slug); // localised display name
    expect(res.body.completion.percent).toBe(20);

    const cleared = await ctx
      .http()
      .put('/v1/me/skills')
      .set(user.auth)
      .send({ teach: [], learn: [] })
      .expect(200);
    expect(cleared.body.teach).toEqual([]);
  });

  it('enforces five per list, no duplicates, only real skills', async () => {
    const user = await signUp(ctx);
    const ids = skills.slice(0, 6).map((s) => s.id);
    await ctx
      .http()
      .put('/v1/me/skills')
      .set(user.auth)
      .send({ teach: ids, learn: [] })
      .expect(400);
    await ctx
      .http()
      .put('/v1/me/skills')
      .set(user.auth)
      .send({ teach: [ids[0], ids[0]], learn: [] })
      .expect(400);
    const res = await ctx
      .http()
      .put('/v1/me/skills')
      .set(user.auth)
      .send({ teach: ['00000000-0000-7000-8000-000000000000'], learn: [] })
      .expect(400);
    expect(res.body.error.code).toBe('unknown_skill');
  });

  it('stores up to three conversation starters, first one shown first', async () => {
    const user = await signUp(ctx);
    const answers = questions
      .slice(0, 3)
      .map((q, i) => ({ questionId: q.id, answer: `Answer ${i}` }));
    const res = await ctx.http().put('/v1/me/prompts').set(user.auth).send({ answers }).expect(200);
    expect(res.body.prompts.map((p: { answer: string }) => p.answer)).toEqual([
      'Answer 0',
      'Answer 1',
      'Answer 2',
    ]);

    await ctx
      .http()
      .put('/v1/me/prompts')
      .set(user.auth)
      .send({ answers: [...answers, { questionId: questions[3]!.id, answer: 'Four' }] })
      .expect(400);
    await ctx
      .http()
      .put('/v1/me/prompts')
      .set(user.auth)
      .send({ answers: [answers[0], answers[0]] })
      .expect(400);
    await ctx
      .http()
      .put('/v1/me/prompts')
      .set(user.auth)
      .send({ answers: [{ questionId: questions[0]!.id, answer: 'x'.repeat(201) }] })
      .expect(400);
  });

  it('stores interests (max 10)', async () => {
    const user = await signUp(ctx);
    const res = await ctx
      .http()
      .put('/v1/me/interests')
      .set(user.auth)
      .send({ interestIds: interests.slice(0, 3).map((i) => i.id) })
      .expect(200);
    expect(res.body.interests).toHaveLength(3);
    await ctx
      .http()
      .put('/v1/me/interests')
      .set(user.auth)
      .send({ interestIds: interests.slice(0, 11).map((i) => i.id) })
      .expect(400);
  });
});

describe('photos', () => {
  it('uploads straight to storage, then registers: the first photo becomes the main one', async () => {
    const user = await signUp(ctx);
    const res = await addPhoto(user);
    expect(res.body.photos).toHaveLength(1);
    expect(res.body.photos[0]).toMatchObject({ isMain: true, position: 0, status: 'PENDING' }); // pending: profile not approved yet
    expect(res.body.photos[0].url).toContain('signature=');
    expect(res.body.completion.percent).toBe(25);
  });

  it('only issues slots for allowed types and sizes', async () => {
    const user = await signUp(ctx);
    const ask = (body: object) =>
      ctx.http().post('/v1/me/photos/upload-url').set(user.auth).send(body);
    await ask({ contentType: 'application/pdf', sizeBytes: 1000 }).expect(400);
    await ask({ contentType: 'image/gif', sizeBytes: 1000 }).expect(400);
    expect(
      (await ask({ contentType: 'image/jpeg', sizeBytes: 99_000_000 }).expect(400)).body.error.code,
    ).toBe('photo_too_large');
    const ok = (await ask({ contentType: 'image/png', sizeBytes: 1000 }).expect(201)).body;
    expect(ok.key).toMatch(new RegExp(`^users/${user.id}/photos/[0-9a-f-]{36}\\.png$`));
  });

  it("refuses to register a photo that was never uploaded, or one from someone else's folder", async () => {
    const user = await signUp(ctx);
    const other = await signUp(ctx);
    const ticket = (
      await ctx
        .http()
        .post('/v1/me/photos/upload-url')
        .set(other.auth)
        .send({ contentType: 'image/jpeg', sizeBytes: 1000 })
        .expect(201)
    ).body;
    ctx.storage.simulateUpload(ticket.key);

    const stolen = await ctx
      .http()
      .post('/v1/me/photos')
      .set(user.auth)
      .send({ key: ticket.key })
      .expect(400);
    expect(stolen.body.error.code).toBe('invalid_photo_key');
    await ctx
      .http()
      .post('/v1/me/photos')
      .set(user.auth)
      .send({ key: `users/${user.id}/photos/../../${other.id}/x.jpg` })
      .expect(400);

    const mine = (
      await ctx
        .http()
        .post('/v1/me/photos/upload-url')
        .set(user.auth)
        .send({ contentType: 'image/jpeg', sizeBytes: 1000 })
        .expect(201)
    ).body;
    const missing = await ctx
      .http()
      .post('/v1/me/photos')
      .set(user.auth)
      .send({ key: mine.key })
      .expect(400);
    expect(missing.body.error.code).toBe('photo_not_uploaded');
  });

  it('deletes a stored file that turns out not to be an allowed image', async () => {
    const user = await signUp(ctx);
    const ticket = (
      await ctx
        .http()
        .post('/v1/me/photos/upload-url')
        .set(user.auth)
        .send({ contentType: 'image/jpeg', sizeBytes: 1000 })
        .expect(201)
    ).body;
    ctx.storage.simulateUpload(ticket.key, 1000, 'text/html');
    expect(
      (await ctx.http().post('/v1/me/photos').set(user.auth).send({ key: ticket.key }).expect(400))
        .body.error.code,
    ).toBe('invalid_photo');
    expect(ctx.storage.has(ticket.key)).toBe(false);
  });

  it('keeps a small copy for lists, and throws both away together', async () => {
    const user = await signUp(ctx);
    await activate(ctx, user);
    const add = async (bytes: Buffer) => {
      const ticket = (
        await ctx
          .http()
          .post('/v1/me/photos/upload-url')
          .set(user.auth)
          .send({ contentType: 'image/jpeg', sizeBytes: bytes.length })
          .expect(201)
      ).body;
      ctx.storage.simulateUpload(ticket.key, bytes.length, 'image/jpeg', bytes);
      const answer = await ctx
        .http()
        .post('/v1/me/photos')
        .set(user.auth)
        .send({ key: ticket.key });
      return { key: ticket.key as string, answer };
    };

    // A page that calls itself a JPEG is not one.
    const fake = await add(Buffer.from('<html></html>'));
    expect(fake.answer.body.error.code).toBe('invalid_photo');
    expect(ctx.storage.has(fake.key)).toBe(false);

    const photo = await sharp({
      create: { width: 1200, height: 900, channels: 3, background: '#6B4FD8' },
    })
      .jpeg()
      .toBuffer();
    const { key, answer } = await add(photo);
    expect(answer.status).toBe(201);
    const small = key.replace('.jpg', '-small.webp');
    expect(ctx.storage.has(small)).toBe(true);
    // The person sees the photo itself, lists show the small one.
    expect(answer.body.photos[0].url).toContain(key);
    const cards = await ctx.app.get(UserSummaryService).summaries([user.id]);
    expect(cards.get(user.id)?.photoUrl).toContain(small);

    await ctx.http().delete(`/v1/me/photos/${answer.body.photos[0].id}`).set(user.auth).expect(200);
    expect([key, small].some((file) => ctx.storage.has(file))).toBe(false);
  });

  it('registering the same photo twice is harmless (a lost response can be retried)', async () => {
    const user = await signUp(ctx);
    const ticket = (
      await ctx
        .http()
        .post('/v1/me/photos/upload-url')
        .set(user.auth)
        .send({ contentType: 'image/jpeg', sizeBytes: 1000 })
        .expect(201)
    ).body;
    ctx.storage.simulateUpload(ticket.key);
    await ctx.http().post('/v1/me/photos').set(user.auth).send({ key: ticket.key }).expect(201);
    const again = await ctx
      .http()
      .post('/v1/me/photos')
      .set(user.auth)
      .send({ key: ticket.key })
      .expect(201);
    expect(again.body.photos).toHaveLength(1);
  });

  it('allows six photos and no more, with every slot used once, when uploads finish together', async () => {
    const user = await signUp(ctx);
    const tickets = await Promise.all(
      Array.from(
        { length: 6 },
        async () =>
          (
            await ctx
              .http()
              .post('/v1/me/photos/upload-url')
              .set(user.auth)
              .send({ contentType: 'image/jpeg', sizeBytes: 1000 })
              .expect(201)
          ).body,
      ),
    );
    tickets.forEach((t) => ctx.storage.simulateUpload(t.key));
    const results = await Promise.all(
      tickets.map((t) => ctx.http().post('/v1/me/photos').set(user.auth).send({ key: t.key })),
    );
    expect(results.every((r) => r.status === 201)).toBe(true);

    const mine = (await me(user).expect(200)).body;
    expect(mine.photos).toHaveLength(6);
    expect(new Set(mine.photos.map((p: { position: number }) => p.position)).size).toBe(6); // every slot used once
    expect(mine.photos.filter((p: { isMain: boolean }) => p.isMain)).toHaveLength(1);

    expect(
      (
        await ctx
          .http()
          .post('/v1/me/photos/upload-url')
          .set(user.auth)
          .send({ contentType: 'image/jpeg', sizeBytes: 1000 })
          .expect(409)
      ).body.error.code,
    ).toBe('photo_limit');
  });

  it('switching the main photo drops the verified tick; deleting the main promotes the next', async () => {
    const user = await signUp(ctx);
    await addPhoto(user);
    const second = (await addPhoto(user)).body.photos;
    await ctx.prisma.user.update({
      where: { id: user.id },
      data: { isPhotoVerified: true, photoVerifiedAt: new Date() },
    });

    const [first, other] = [
      second.find((p: { isMain: boolean }) => p.isMain),
      second.find((p: { isMain: boolean }) => !p.isMain),
    ];
    const otherKey = (await ctx.prisma.userPhoto.findUniqueOrThrow({ where: { id: other.id } }))
      .key;
    const switched = await ctx
      .http()
      .patch(`/v1/me/photos/${other.id}`)
      .set(user.auth)
      .send({ isMain: true })
      .expect(200);
    expect(
      switched.body.photos
        .filter((p: { isMain: boolean }) => p.isMain)
        .map((p: { id: string }) => p.id),
    ).toEqual([other.id]);
    expect(switched.body.isPhotoVerified).toBe(false);

    const removed = await ctx.http().delete(`/v1/me/photos/${other.id}`).set(user.auth).expect(200);
    expect(removed.body.photos).toHaveLength(1);
    expect(removed.body.photos[0]).toMatchObject({ id: first.id, isMain: true });
    await new Promise((resolve) => setImmediate(resolve)); // storage cleanup runs after the response
    expect(ctx.storage.has(otherKey)).toBe(false);
  });

  it("cannot touch another person's photo", async () => {
    const owner = await signUp(ctx);
    const intruder = await signUp(ctx);
    const photo = (await addPhoto(owner)).body.photos[0];
    await ctx
      .http()
      .patch(`/v1/me/photos/${photo.id}`)
      .set(intruder.auth)
      .send({ isMain: true })
      .expect(404);
    await ctx.http().delete(`/v1/me/photos/${photo.id}`).set(intruder.auth).expect(404);
    expect((await me(owner).expect(200)).body.photos).toHaveLength(1);
  });

  it('photos added after approval go live immediately', async () => {
    const user = await signUp(ctx);
    await activate(ctx, user);
    expect((await addPhoto(user)).body.photos[0].status).toBe('APPROVED');
  });
});

describe('onboarding', () => {
  const complete = (user: TestUser) => ctx.http().post('/v1/me/onboarding/complete').set(user.auth);

  it('needs a birthday, gender, city and a photo before the profile can be sent for review', async () => {
    const user = await signUp(ctx);
    expect((await me(user).expect(200)).body.onboardingCompleted).toBe(false);

    const none = await complete(user).expect(422);
    expect(none.body.error.code).toBe('onboarding_incomplete');
    expect(none.body.error.details.missing).toEqual(['dateOfBirth', 'gender', 'city', 'photo']);

    await patch(user, { dateOfBirth: '2000-04-21', gender: 'MALE' }).expect(200);
    expect((await complete(user).expect(422)).body.error.details.missing).toEqual([
      'city',
      'photo',
    ]);

    await patch(user, { cityId: city.id }).expect(200);
    expect((await complete(user).expect(422)).body.error.details.missing).toEqual(['photo']);
    expect((await me(user).expect(200)).body.onboardingCompleted).toBe(false);

    await addPhoto(user);
    const done = await complete(user).expect(200);
    expect(done.body.onboardingCompleted).toBe(true);
    expect(done.body.status).toBe('PENDING_APPROVAL'); // sent for review, not approved
  });

  it('is harmless to send twice, and keeps the first time it was sent', async () => {
    const user = await signUp(ctx);
    await patch(user, { dateOfBirth: '1999-01-02', gender: 'FEMALE', cityId: city.id }).expect(200);
    await addPhoto(user);
    await complete(user).expect(200);
    const first = await ctx.prisma.user.findUniqueOrThrow({
      where: { id: user.id },
      select: { onboardingCompletedAt: true },
    });
    await complete(user).expect(200);
    const second = await ctx.prisma.user.findUniqueOrThrow({
      where: { id: user.id },
      select: { onboardingCompletedAt: true },
    });
    expect(second.onboardingCompletedAt).toEqual(first.onboardingCompletedAt);
  });

  it('needs a sign-in', async () => {
    await ctx.http().post('/v1/me/onboarding/complete').expect(401);
  });
});

describe('settings', () => {
  it('has sensible defaults and changes only what is sent', async () => {
    const user = await signUp(ctx);
    const defaults = (await ctx.http().get('/v1/me/settings').set(user.auth).expect(200)).body;
    expect(defaults).toMatchObject({
      pushMessages: true,
      showOnMeet: true,
      // Being put in a group with people you do not know is something you ask for.
      smallGroupActivities: false,
      shareDistance: false,
      darkMode: 'system',
    });

    const res = await ctx
      .http()
      .patch('/v1/me/settings')
      .set(user.auth)
      .send({ pushGames: false, darkMode: 'dark', bogus: true })
      .expect(200);
    expect(res.body).toMatchObject({ pushGames: false, darkMode: 'dark', pushMessages: true });
    expect(res.body).not.toHaveProperty('userId');
    expect(res.body).not.toHaveProperty('bogus');
    await ctx
      .http()
      .patch('/v1/me/settings')
      .set(user.auth)
      .send({ darkMode: 'sepia' })
      .expect(400);
    await ctx.http().patch('/v1/me/settings').set(user.auth).send({ pushGames: 'yes' }).expect(400);
  });
});

describe('name and gender change requests', () => {
  it('records one pending request per field, and shows it on my profile', async () => {
    const user = await signUp(ctx);
    const req = (body: object) =>
      ctx.http().post('/v1/me/change-requests').set(user.auth).send(body);
    const created = (await req({ field: 'NAME', newValue: '  Ayesha   Noor ' }).expect(201)).body;
    expect(created).toMatchObject({ field: 'NAME', newValue: 'Ayesha Noor', status: 'PENDING' });

    expect(
      (await req({ field: 'NAME', newValue: 'Another Name' }).expect(409)).body.error.code,
    ).toBe('request_pending');
    await req({ field: 'GENDER', newValue: 'FEMALE' }).expect(201);
    await req({ field: 'GENDER', newValue: 'ROBOT' }).expect(400);
    await req({ field: 'NAME', newValue: 'A' }).expect(400);

    expect((await me(user).expect(200)).body.pendingChangeRequests.sort()).toEqual([
      'GENDER',
      'NAME',
    ]);
    expect(
      (await ctx.http().get('/v1/me/change-requests').set(user.auth).expect(200)).body,
    ).toHaveLength(2);
  });
});

describe('privacy', () => {
  it("never exposes another person's data through /me", async () => {
    const a = await signUp(ctx, { displayName: 'Person A' });
    const b = await signUp(ctx, { displayName: 'Person B' });
    expect((await me(a).expect(200)).body.displayName).toBe('Person A');
    expect((await me(b).expect(200)).body.displayName).toBe('Person B');
    expect(JSON.stringify((await me(a).expect(200)).body)).not.toContain(b.email);
  });
});
