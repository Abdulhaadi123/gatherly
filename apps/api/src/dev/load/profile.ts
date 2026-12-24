/**
 * Opens every page of the API once as a very busy member and once as an admin, on a database the size
 * of a year, and says what each one costs the database. Finds what a load test only feels: a query per
 * row, a missing index, a list read to its end.
 *
 *   node dist/dev/load/profile.js [--people 20000] [--slow 15] [--plans] [--only events] [--keep a-folder]
 *
 * With `--keep` the filled database stays in that folder, and the next run starts at once.
 * Statements the API gives a name are measured with the plan Postgres settles on: after five times it may
 * keep one made without knowing the values, when that looks no worse.
 */
import '../dev-env.js';
import { parseArgs } from 'node:util';
import { PrismaPg } from '@prisma/adapter-pg';
import pg from 'pg';
import { buildOpenApiDocument } from '../../bootstrap.js';
import { PrismaClient } from '../../generated/prisma/client.js';
import { AdminTokenService } from '../../modules/admin/admin-token.service.js';
import { seedReferenceData } from '../../seed/seed.js';
import { nameable } from '../../infrastructure/prisma/statement-names.js';
import { DevStorage } from '../dev-storage.js';
import { startInProcessDatabase } from '../in-process-database.js';
import { startLocalApi } from '../local-api.js';
import { crowdOf } from './crowd.js';
import { prepare } from './prepare.js';

const { values } = parseArgs({
  options: {
    people: { type: 'string', default: '20000' },
    slow: { type: 'string', default: '15' },
    /** Only pages with this in their address. */
    only: { type: 'string', default: '' },
    plans: { type: 'boolean', default: false },
    keep: { type: 'string' },
  },
});
const SLOW_MS = Number(values.slow);
const PORT = 3900;

const database = await startInProcessDatabase(values.keep);
const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString: database.url, max: 1 }),
  log: [{ emit: 'event', level: 'query' }],
});
const asked: { query: string; params: string }[] = [];
prisma.$on('query', (event) => asked.push(event));

await seedReferenceData(prisma as unknown as PrismaClient);
await prisma.$disconnect();
const db = new pg.Client({ connectionString: database.url });
await db.connect();
let started = Date.now();
await prepare(db, {
  people: 2,
  jwtSecret: process.env.JWT_ACCESS_SECRET!,
  size: crowdOf(Number(values.people)),
});
// As production is set up (migration 0027): on SSDs a jump costs about as much as the next page.
await db.query('SET random_page_cost = 1.1');
console.error(`Filled the database in ${Math.round((Date.now() - started) / 1000)} s.`);

const one = async (sql: string) => (await db.query(sql)).rows[0]?.id as string;
// Person 1 has the most of everything: chats, posts, events to run.
const viewer = await one(`SELECT "id" FROM "users" WHERE "email" LIKE 'person-1@%'`);
const session = await one(
  `INSERT INTO "sessions" ("id", "userId", "tokenHash", "expiresAt")
   VALUES (gen_random_uuid(), '${viewer}', 'profile-' || gen_random_uuid(), now() + interval '1 day') RETURNING "id"`,
);
const admin = await one(
  `INSERT INTO "admin_users" ("id", "email", "displayName", "role", "passwordHash")
   VALUES (gen_random_uuid(), 'profile-' || gen_random_uuid() || '@load.invalid', 'Profile', 'SUPER_ADMIN', '-') RETURNING "id"`,
);
const popular = (table: string, count: string, where = 'true') =>
  one(`SELECT "id" FROM "${table}" WHERE ${where} ORDER BY "${count}" DESC LIMIT 1`);
const [circle, event, post, plan, chat] = [
  await popular('communities', 'memberCount'),
  await popular('events', 'attendeeCount', `"startsAt" > now() AND "hostId" = '${viewer}'`),
  await popular('posts', 'commentCount', `"communityId" IS NULL`),
  await one(`SELECT "id" FROM "plans" WHERE "expiresAt" > now() LIMIT 1`),
  await one(
    `SELECT "conversationId" AS id FROM "conversation_members" WHERE "userId" = '${viewer}' LIMIT 1`,
  ),
];
const lounge = await one(
  `SELECT k."id" FROM "communities" k JOIN "users" u ON u."cityId" = k."cityId"
   WHERE k."isLounge" AND u."id" = '${viewer}'`,
);
const loungeChat = await one(`SELECT "id" FROM "conversations" WHERE "communityId" = '${lounge}'`);
const other = await one(`SELECT "id" FROM "users" WHERE "email" LIKE 'person-2@%'`);
await db.end();

const app = await startLocalApi(PORT, {
  prisma: Object.assign(prisma, { onModuleDestroy: async () => undefined }) as never,
  storage: new DevStorage(`http://localhost:${PORT}`),
  mailer: { send: async () => undefined },
});
const { SignJWT } = await import('jose');
const memberToken = await new SignJWT({ sid: session })
  .setProtectedHeader({ alg: 'HS256' })
  .setSubject(viewer)
  .setIssuer('gatherly-api')
  .setAudience('gatherly-app')
  .setIssuedAt()
  .setExpirationTime('1h')
  .sign(new TextEncoder().encode(process.env.JWT_ACCESS_SECRET!));
const adminToken = await app.get(AdminTokenService).sign(admin, true);

const ids: Record<string, string> = {
  circleId: circle,
  eventId: event,
  postId: post,
  planId: plan,
  chatId: chat,
  id: other,
  kind: 'events',
  targetId: event,
};
/** Searches and filters, which read other indexes than the plain list. */
const VARIANTS = [
  '/v1/circles?q=circle%2012',
  '/v1/circles?includeJoined=true',
  '/v1/events?q=event%2012',
  '/v1/events?when=past',
  `/v1/events?circleId=${circle}`,
  `/v1/events?hostId=${other}`,
  '/v1/plans?q=plan%2012',
  '/v1/posts?sort=recommended',
  '/v1/posts?global=true',
  `/v1/posts?circleId=${circle}`,
  `/v1/posts?circleId=${circle}&sort=recommended`,
  '/v1/chats?tab=events',
  `/v1/circles/${lounge}`,
  `/v1/circles/${lounge}/members`,
  `/v1/circles/${lounge}/members?q=person%2012`,
  `/v1/chats/${loungeChat}`,
  `/v1/chats/${loungeChat}/messages`,
  `/v1/chats/${loungeChat}/search?q=message%2012`,
  '/v1/admin/users?q=person%201234',
  '/v1/admin/events?q=event%20123',
  '/v1/admin/posts?q=number%20123',
];
const { paths } = buildOpenApiDocument(app);
const pages = [
  ...Object.entries(paths)
    .filter(([path, operations]) => operations.get && !path.startsWith('/health'))
    .map(([path]) => path.replace(/\{(\w+)\}/g, (_, name: string) => ids[name] ?? viewer))
    .map((path) => (path === '/v1/games/leaderboard' ? `${path}?type=EIGHT_BALL_POOL` : path)),
  ...VARIANTS,
].filter((page) => page.includes(values.only));

/** What the database says about one statement, once it has run it. */
async function explain(query: string, params: unknown[]): Promise<Explained | undefined> {
  type Answer = Record<'QUERY PLAN', Explained[]>[];
  const how = 'EXPLAIN (ANALYZE, FORMAT JSON)';
  if (!nameable(query)) {
    const plans = await prisma
      .$queryRawUnsafe<Answer>(`${how} ${query}`, ...params)
      .catch(() => null);
    return plans?.[0]?.['QUERY PLAN'][0];
  }
  const literal = (value: unknown): string =>
    Array.isArray(value)
      ? pg.escapeLiteral(`{${value.map((v) => JSON.stringify(v)).join(',')}}`)
      : value === null
        ? 'NULL'
        : pg.escapeLiteral(String(value));
  try {
    await prisma.$executeRawUnsafe(`PREPARE profiled AS ${query}`);
    const given = params.length > 0 ? `(${params.map(literal).join(', ')})` : '';
    let plans: Answer = [];
    for (let time = 0; time <= 5; time += 1)
      plans = await prisma.$queryRawUnsafe<Answer>(`${how} EXECUTE profiled${given}`);
    return plans[0]?.['QUERY PLAN'][0];
  } catch (error) {
    console.error(`  no plan: ${(error as Error).message.slice(0, 200)}`);
    return undefined;
  } finally {
    await prisma.$executeRawUnsafe('DEALLOCATE ALL').catch(() => undefined);
  }
}

interface Row {
  page: string;
  status: number;
  queries: number;
  /** The same statement this often: a query per row of the list. */
  repeated: number;
  dbMs: number;
  /** What the database thinks before it starts. The same statement needs this again every time. */
  planMs: number;
}
interface Explained {
  Plan: object;
  'Execution Time': number;
  'Planning Time': number;
}
const rows: Row[] = [];
const repeats: string[] = [];
const slow: { page: string; ms: number; query: string; plan: string }[] = [];
for (const page of pages) {
  const token = page.startsWith('/v1/admin') ? adminToken : memberToken;
  const open = () =>
    fetch(`http://127.0.0.1:${PORT}${page}`, { headers: { authorization: `Bearer ${token}` } });
  console.error(page);
  // Twice: the first fills the caches every later visit finds.
  await (await open()).arrayBuffer();
  asked.length = 0;
  const response = await open();
  await response.arrayBuffer();
  const queries = asked.splice(0);

  let dbMs = 0;
  let planMs = 0;
  for (const { query, params } of queries) {
    if (!/^\s*(SELECT|WITH)/i.test(query)) continue;
    const plan = await explain(query, JSON.parse(params) as unknown[]);
    if (!plan) continue;
    dbMs += plan['Execution Time'];
    planMs += plan['Planning Time'];
    if (plan['Execution Time'] >= SLOW_MS)
      slow.push({ page, ms: plan['Execution Time'], query, plan: JSON.stringify(plan.Plan) });
  }
  asked.length = 0;
  const times = new Map<string, number>();
  for (const { query } of queries) times.set(query, (times.get(query) ?? 0) + 1);
  for (const [query, count] of times)
    if (count > 2) repeats.push(`${count} x  ${page}\n  ${query.slice(0, 300)}`);
  rows.push({
    page: page.replace(/[0-9a-f]{8}-[0-9a-f-]{27}/g, ':id'),
    status: response.status,
    queries: queries.length,
    repeated: Math.max(0, ...times.values()),
    dbMs: Math.round(dbMs * 10) / 10,
    planMs: Math.round(planMs * 10) / 10,
  });
}

console.table(rows.toSorted((a, b) => b.dbMs - a.dbMs));
for (const { page, ms, query, plan } of slow.toSorted((a, b) => b.ms - a.ms)) {
  console.log(`\n${ms.toFixed(0)} ms  ${page}\n  ${query.slice(0, 1500)}`);
  if (values.plans) console.log(`  ${plan}`);
}
if (repeats.length > 0) console.log(`\nRepeated statements\n${repeats.join('\n')}`);

// Every index costs something with every row written, so each has to be read by something.
await prisma.$queryRawUnsafe('SELECT pg_stat_force_next_flush()').catch(() => undefined);
const idle = await prisma.$queryRawUnsafe<{ line: string }[]>(
  `SELECT indexrelname || ' (' || pg_size_pretty(pg_relation_size(s.indexrelid)) || ')' AS line
   FROM pg_stat_user_indexes s JOIN pg_index i ON i.indexrelid = s.indexrelid
   WHERE s.idx_scan = 0 AND NOT i.indisunique ORDER BY pg_relation_size(s.indexrelid) DESC LIMIT 40`,
);
console.log(`\nIndexes that no page read\n  ${idle.map((row) => row.line).join('\n  ')}`);
await app.close();
await prisma.$disconnect();
await database.stop();
process.exit(0);
