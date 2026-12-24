import { randomUUID } from 'node:crypto';
import { hash } from '@node-rs/argon2';
import { totpCode } from '../../src/common/crypto/totp.js';
import type { AdminRole } from '../../src/generated/prisma/enums.js';
import type { TestContext } from './test-app.js';

export const PASSWORD = 'river-Lamp-4821';

export interface TestUser {
  id: string;
  email: string;
  password: string;
  accessToken: string;
  refreshToken: string;
  auth: { Authorization: string };
}

/** Registers a real account through the public API. */
export async function signUp(
  ctx: TestContext,
  overrides: Partial<{
    email: string;
    password: string;
    displayName: string;
    language: string;
  }> = {},
): Promise<TestUser> {
  const email = overrides.email ?? `user-${randomUUID().slice(0, 8)}@example.com`;
  const password = overrides.password ?? PASSWORD;
  const res = await ctx
    .http()
    .post('/v1/auth/email/register')
    .send({
      email,
      password,
      displayName: overrides.displayName ?? 'Test User',
      language: overrides.language ?? 'en',
      acceptTerms: true,
    })
    .expect(201);
  return {
    id: res.body.user.id,
    email,
    password,
    accessToken: res.body.tokens.accessToken,
    refreshToken: res.body.tokens.refreshToken,
    auth: { Authorization: `Bearer ${res.body.tokens.accessToken}` },
  };
}

/** What an admin approval does, without going through the admin API (used by tests for other features). */
export async function activate(ctx: TestContext, user: TestUser): Promise<void> {
  await ctx.prisma.user.update({
    where: { id: user.id },
    data: { status: 'ACTIVE', approvedAt: new Date(), emailVerifiedAt: new Date() },
  });
  ctx.redis.flush(); // drop the cached "pending" status
}

/** Marks the sign-up steps as done (what "Finish onboarding" does), without going through the screens. */
export async function completeOnboarding(ctx: TestContext, user: TestUser): Promise<void> {
  await ctx.prisma.user.update({
    where: { id: user.id },
    data: { onboardingCompletedAt: new Date() },
  });
}

/** A registered and approved user: the usual starting point for feature tests. */
export async function activeUser(ctx: TestContext, displayName = 'Active User'): Promise<TestUser> {
  const user = await signUp(ctx, { displayName });
  await activate(ctx, user);
  return user;
}

/** The 6-digit code in the most recent email sent to `email`. */
export function lastCode(ctx: TestContext, email: string): string {
  const mail = [...ctx.mailer.sent].reverse().find((m) => m.to === email);
  const code = mail?.text.match(/\b(\d{6})\b/)?.[1];
  if (!code) throw new Error(`No email with a code was sent to ${email}`);
  return code;
}

export const ADMIN_PASSWORD = 'admin-Passphrase-2026';

export interface TestAdmin {
  id: string;
  email: string;
  token: string;
  auth: { Authorization: string };
  secret: string;
}

/** An admin with two-factor already set up, signed in. `role` picks what they may do. */
export async function createAdmin(ctx: TestContext, role: AdminRole): Promise<TestAdmin> {
  const email = `admin-${randomUUID().slice(0, 8)}@example.com`;
  const row = await ctx.prisma.adminUser.create({
    data: {
      email,
      displayName: `Admin ${role}`,
      role,
      passwordHash: await hash(ADMIN_PASSWORD, { memoryCost: 1024, timeCost: 1, parallelism: 1 }),
    },
  });

  const first = (
    await ctx
      .http()
      .post('/v1/admin/auth/login')
      .send({ email, password: ADMIN_PASSWORD })
      .expect(200)
  ).body;
  const setup = (
    await ctx
      .http()
      .post('/v1/admin/auth/2fa/setup')
      .set('Authorization', `Bearer ${first.token}`)
      .expect(200)
  ).body;
  const done = (
    await ctx
      .http()
      .post('/v1/admin/auth/2fa/confirm')
      .set('Authorization', `Bearer ${first.token}`)
      .send({ code: totpCode(setup.secret, Date.now()) })
      .expect(200)
  ).body;
  return {
    id: row.id,
    email,
    token: done.token,
    auth: { Authorization: `Bearer ${done.token}` },
    secret: setup.secret,
  };
}

/** An approved circle whose first person owns it. */
export async function circleOf(
  ctx: TestContext,
  cityId: string,
  size: number,
): Promise<[TestUser[], string]> {
  const people: TestUser[] = [];
  for (let i = 0; i < size; i += 1) people.push(await activeUser(ctx, `Member ${i}`));
  const made = await ctx.prisma.community.create({
    data: {
      name: `Circle of ${people[0]!.email}`,
      description: 'For talking',
      coverKey: 'covers/test.jpg',
      category: 'SOCIAL',
      cityId,
      createdById: people[0]!.id,
      status: 'APPROVED',
      memberCount: size,
      members: {
        create: people.map((p, i) => ({
          userId: p.id,
          role: i === 0 ? ('OWNER' as const) : ('MEMBER' as const),
          status: 'ACTIVE' as const,
        })),
      },
    },
  });
  return [people, made.id];
}
