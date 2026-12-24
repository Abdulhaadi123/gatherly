import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildOpenApiDocument } from '../src/bootstrap.js';
import { PrismaService } from '../src/infrastructure/prisma/prisma.service.js';
import { MetricsRegistry } from '../src/infrastructure/metrics/registry.js';
import { loadEnv } from '../src/config/env.schema.js';
import { createAdmin, signUp } from './support/helpers.js';
import { type TestContext, createTestContext } from './support/test-app.js';

/**
 * Who may knock on which door, asked of EVERY route the API has. A new route is closed until somebody
 * opens it on purpose, by adding it to a list below where a reviewer sees it.
 */
const FOR_EVERYBODY = [
  'GET /health/live',
  'GET /health/ready',
  'GET /v1/cities',
  'GET /v1/interests',
  'GET /v1/meta/app-config',
  'GET /v1/prompts',
  'GET /v1/skills',
  'POST /v1/admin/auth/login',
  'POST /v1/auth/appeals',
  'POST /v1/auth/email/login',
  'POST /v1/auth/email/register',
  'POST /v1/auth/password/forgot',
  'POST /v1/auth/password/reset',
  'POST /v1/auth/refresh',
  // Checks its own secret; without one it does not exist.
  'POST /v1/billing/webhook/revenuecat',
];

const ENDS_SESSION = ['POST /v1/auth/logout', 'POST /v1/auth/logout-all', 'POST /v1/me/deactivate'];

type Method = 'get' | 'post' | 'put' | 'patch' | 'delete';
const SOME_ID = '0190c0de-0000-7000-8000-000000000001';

let ctx: TestContext;
let routes: { name: string; method: Method; url: string; admin: boolean }[];

beforeAll(async () => {
  process.env.METRICS_TOKEN = 'metrics-token-for-the-tests';
  ctx = await createTestContext();
  const { paths } = buildOpenApiDocument(ctx.app);
  routes = Object.entries(paths).flatMap(([path, operations]) =>
    (Object.keys(operations) as Method[]).map((method) => ({
      name: `${method.toUpperCase()} ${path}`,
      method,
      url: path.replaceAll(/\{[^}]+\}/g, SOME_ID),
      admin: path.startsWith('/v1/admin/'),
    })),
  );
});
afterAll(async () => {
  await ctx.close();
  delete process.env.METRICS_TOKEN;
});

/** The status (and error code) every one of these routes answers with. */
async function knock(list: typeof routes, headers: Record<string, string> = {}) {
  const answers = [];
  for (const route of list) {
    const res = await ctx.http()[route.method](route.url).set(headers).send();
    answers.push({
      name: route.name,
      status: res.status,
      code: res.body?.error?.code as string | undefined,
    });
  }
  return answers;
}

describe('every route of the API', () => {
  it('asks for a sign-in, except the few that are meant for everybody', async () => {
    expect(routes.length).toBeGreaterThan(200);
    const open = (await knock(routes)).filter((answer) => answer.status !== 401);
    expect(open.map((answer) => answer.name).sort()).toEqual(FOR_EVERYBODY);
  });

  it('keeps members out of the admin routes and admins out of the app', async () => {
    const [member, admin] = [await signUp(ctx), await createAdmin(ctx, 'SUPER_ADMIN')];
    const own = routes.filter((route) => !FOR_EVERYBODY.includes(route.name));
    const asMember = await knock(
      own.filter((route) => route.admin),
      member.auth,
    );
    expect(asMember.filter((answer) => answer.status !== 401)).toEqual([]);
    const asAdmin = await knock(
      own.filter((route) => !route.admin),
      admin.auth,
    );
    expect(asAdmin.filter((answer) => answer.status !== 401)).toEqual([]);
  });

  it('lets every admin role into its own work only', async () => {
    const doors = routes.filter((route) => route.admin && !FOR_EVERYBODY.includes(route.name));
    const allowed = async (role: 'MODERATOR' | 'FINANCE' | 'SUPPORT') => {
      const admin = await createAdmin(ctx, role);
      // Only reading routes are tried further than the door; the rest stop at the missing body.
      const answers = await knock(doors, admin.auth);
      return new Set(
        answers
          .filter((answer) => answer.code !== 'insufficient_role')
          .map((answer) => answer.name.split('/')[3]!),
      );
    };
    expect([...(await allowed('FINANCE'))].sort()).toEqual([
      'auth',
      'boosts',
      'payments',
      'payouts',
      'refunds',
      'subscriptions',
      'waiting',
    ]);
    expect([...(await allowed('SUPPORT'))].sort()).toEqual([
      'auth',
      'change-requests',
      'users',
      'waiting',
    ]);
    const moderator = await allowed('MODERATOR');
    for (const closed of ['growth', 'metrics', 'payments', 'payouts', 'refunds', 'audit-logs'])
      expect(moderator.has(closed), closed).toBe(false);
  });

  it('lets somebody who waits for approval touch only their own account', async () => {
    const waiting = await signUp(ctx);
    const answers = await knock(
      routes
        .filter((route) => !route.admin && !FOR_EVERYBODY.includes(route.name))
        // These end the session, and every answer after that would be about the session.
        .filter((route) => !ENDS_SESSION.includes(route.name)),
      waiting.auth,
    );
    const open = answers.filter((answer) => answer.code !== 'profile_pending_approval');
    const elsewhere = open.filter(
      (answer) => !/ \/v1\/(me|auth|notifications|devices)(\/|$)/.test(answer.name),
    );
    expect(elsewhere).toEqual([]);
  });
});

describe('monitoring', () => {
  it('is hidden without the token, and labels requests by route', async () => {
    await ctx.http().get('/metrics').expect(404);
    await ctx.http().get('/metrics').set('Authorization', 'Bearer something-else').expect(404);
    const { text } = await ctx
      .http()
      .get('/metrics')
      .set('Authorization', 'Bearer metrics-token-for-the-tests')
      .expect(200);
    expect(text).toMatch(/process_resident_memory_bytes \d+/);
    expect(text).toMatch(/live_connections 0/);
    expect(text).toContain(
      'http_request_duration_seconds_count{method="GET",route="/v1/events/:eventId",status="401"}',
    );
    expect(text).not.toContain(SOME_ID);
  });

  it('counts the connections of the real database client', async () => {
    const registry = new MetricsRegistry();
    const env = { ...loadEnv(), DATABASE_URL: ctx.db.url, DATABASE_POOL_MAX: 1 };
    const prisma = new PrismaService(
      { get: (key: keyof typeof env) => env[key] } as never,
      registry,
    );
    expect(registry.text()).toContain('db_pool_connections 0');
    await expect(prisma.city.count()).resolves.toBe(0);
    expect(registry.text()).toContain('db_pool_connections 1');
    await prisma.onModuleDestroy();
    expect(registry.text()).toContain('db_pool_connections 0');
  });
});
