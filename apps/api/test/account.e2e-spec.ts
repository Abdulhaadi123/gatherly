import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PASSWORD, activeUser, signUp } from './support/helpers.js';
import { type TestContext, createTestContext } from './support/test-app.js';

let ctx: TestContext;
beforeAll(async () => {
  ctx = await createTestContext();
});
afterAll(async () => {
  await ctx.close();
});

describe('deactivate', () => {
  it('pauses the account: signed out everywhere, hidden from others, back on the next sign-in', async () => {
    const user = await activeUser(ctx, 'Taking A Break');
    const other = await activeUser(ctx);
    await ctx.http().post('/v1/me/deactivate').set(user.auth).expect(204);

    expect((await ctx.http().get('/v1/me').set(user.auth).expect(401)).body.error.code).toBe(
      'session_revoked',
    );
    await ctx.http().get(`/v1/users/${user.id}`).set(other.auth).expect(404);

    const back = (
      await ctx
        .http()
        .post('/v1/auth/email/login')
        .send({ email: user.email, password: user.password })
        .expect(200)
    ).body;
    expect(back.user.status).toBe('ACTIVE');
    await ctx.http().get(`/v1/users/${user.id}`).set(other.auth).expect(200);
  });
});

describe('delete account', () => {
  it('needs the right password, then erases personal data and every way back in', async () => {
    const user = await activeUser(ctx, 'Going Away');
    const friend = await activeUser(ctx);
    await ctx
      .http()
      .patch('/v1/me')
      .set(user.auth)
      .send({ bio: 'private bio', dateOfBirth: '1997-02-03', gender: 'MALE', university: 'LUMS' })
      .expect(200);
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
    const request = (
      await ctx
        .http()
        .post('/v1/connections')
        .set(user.auth)
        .send({ userId: friend.id })
        .expect(201)
    ).body;
    await ctx
      .http()
      .post(`/v1/connections/${request.id}/respond`)
      .set(friend.auth)
      .send({ action: 'accept' })
      .expect(200);

    // Wrong password: nothing happens.
    expect(
      (
        await ctx
          .http()
          .post('/v1/me/delete-account')
          .set(user.auth)
          .send({ password: 'not-my-password-1' })
          .expect(401)
      ).body.error.code,
    ).toBe('invalid_credentials');
    expect(
      (await ctx.http().post('/v1/me/delete-account').set(user.auth).send({}).expect(401)).body
        .error.code,
    ).toBe('invalid_credentials');
    await ctx.http().get('/v1/me').set(user.auth).expect(200);

    await ctx
      .http()
      .post('/v1/me/delete-account')
      .set(user.auth)
      .send({ password: user.password })
      .expect(204);

    // Personal data is gone from the row itself, not just hidden.
    const row = await ctx.prisma.user.findUniqueOrThrow({ where: { id: user.id } });
    expect(row).toMatchObject({
      status: 'DELETED',
      displayName: 'Deleted user',
      bio: null,
      university: null,
      dateOfBirth: null,
      gender: null,
      cityId: null,
    });
    expect(row.email).toBe(`deleted+${user.id}@deleted.invalid`);
    expect(row.deletedAt).not.toBeNull();
    for (const table of [
      'authIdentity',
      'session',
      'userPhoto',
      'userSettings',
      'notification',
      'device',
    ] as const) {
      expect(
        await (ctx.prisma[table] as unknown as { count(args: object): Promise<number> }).count({
          where: { userId: user.id },
        }),
      ).toBe(0);
    }
    expect(
      await ctx.prisma.connection.count({
        where: { OR: [{ requesterId: user.id }, { addresseeId: user.id }] },
      }),
    ).toBe(0);
    expect(ctx.storage.has(ticket.key)).toBe(false);

    // No way back in, and invisible to everyone.
    expect((await ctx.http().get('/v1/me').set(user.auth).expect(401)).body.error.code).toBe(
      'session_revoked',
    );
    expect(
      (
        await ctx
          .http()
          .post('/v1/auth/email/login')
          .send({ email: user.email, password: user.password })
          .expect(401)
      ).body.error.code,
    ).toBe('invalid_credentials');
    await ctx.http().get(`/v1/users/${user.id}`).set(friend.auth).expect(404);
    expect(
      (await ctx.http().get('/v1/connections').set(friend.auth).expect(200)).body.items,
    ).toHaveLength(0);

    // The address is free again.
    await signUp(ctx, { email: user.email });
  });

  it('is available to people whose profile is still pending', async () => {
    const pending = await signUp(ctx);
    await ctx
      .http()
      .post('/v1/me/delete-account')
      .set(pending.auth)
      .send({ password: PASSWORD })
      .expect(204);
  });
});
