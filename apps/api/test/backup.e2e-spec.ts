import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import { pg_trgm } from '@electric-sql/pglite/contrib/pg_trgm';
import { pgDump } from '@electric-sql/pglite-tools/pg_dump';
import pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { type CrowdSize, seedCrowd } from '../src/dev/load/crowd.js';
import { seedReferenceData } from '../src/seed/seed.js';
import { type TestContext, createTestContext } from './support/test-app.js';

/**
 * The restore drill, on every pull request: a database with people, chats and money is dumped with the
 * real pg_dump, put into an empty one, and must come back whole. It proves the schema survives the
 * trip and that `infra/backup/check.sql` says so; the drill with a real copy is in docs/RUNBOOK.md.
 */
const CHECK = readFileSync(join(import.meta.dirname, '../../../infra/backup/check.sql'), 'utf8');
const SMALL: CrowdSize = {
  people: 200,
  circles: 10,
  events: 40,
  posts: 300,
  plans: 40,
  chats: 60,
  messagesPerChat: 5,
};

let ctx: TestContext;
let copy: PGlite;

const problems = async (db: PGlite) =>
  (await db.query<{ problem: string }>(CHECK)).rows.map((row) => row.problem);

beforeAll(async () => {
  ctx = await createTestContext();
  await seedReferenceData(ctx.prisma);
  const { id: userId } = await ctx.prisma.user.create({
    data: { email: 'payer@example.com', displayName: 'Payer', status: 'ACTIVE' },
    select: { id: true },
  });
  await ctx.prisma.payment.create({
    data: {
      userId,
      purpose: 'PROFILE_BOOST',
      amountMinor: 50_000,
      provider: 'MANUAL_BANK',
      status: 'VERIFIED',
      ledger: {
        create: {
          account: 'PLATFORM',
          direction: 'CREDIT',
          amountMinor: 50_000,
          reason: 'BOOST',
        },
      },
    },
  });
  await ctx.prisma.$disconnect();
  const client = new pg.Client({ connectionString: ctx.db.url });
  await client.connect();
  await seedCrowd(client, SMALL);
  await client.end();

  const dump = await (await pgDump({ pg: ctx.db.db, args: ['--no-owner'] })).text();
  copy = await PGlite.create({ extensions: { pg_trgm } });
  await copy.exec(dump);
  await copy.exec('SET search_path = public');
});
afterAll(async () => {
  await copy?.close();
  await ctx.close();
});

describe('a backup', () => {
  it('comes back with every row of every table', async () => {
    const { rows: tables } = await ctx.db.db.query<{ name: string }>(
      `SELECT table_name AS name FROM information_schema.tables
       WHERE table_schema = 'public' AND table_type = 'BASE TABLE'`,
    );
    expect(tables.length).toBeGreaterThan(60);
    const count = async (db: PGlite) => {
      const all: Record<string, number> = {};
      for (const { name } of tables)
        all[name] = (
          await db.query<{ n: number }>(`SELECT count(*)::int AS n FROM public."${name}"`)
        ).rows[0]!.n;
      return all;
    };
    const before = await count(ctx.db.db);
    expect(before).toMatchObject({ users: 201, ledger_entries: 1 });
    expect(before.messages).toBeGreaterThan(100);
    expect(await count(copy)).toEqual(before);
  });

  it('keeps the rules that protect the data', async () => {
    await expect(copy.query('DELETE FROM "ledger_entries"')).rejects.toThrow(/append-only/);
    await expect(
      copy.query(
        `UPDATE "users" SET "email" = 'Loud@Example.com' WHERE "email" = 'payer@example.com'`,
      ),
    ).rejects.toThrow(/users_email_lowercase/);
    expect(await problems(copy)).toEqual([]);
  });

  it('is refused by the check when something is missing', async () => {
    await copy.exec(`
      DROP TRIGGER ledger_entries_no_truncate ON "ledger_entries";
      UPDATE "communities" SET "memberCount" = "memberCount" + 1
        WHERE "id" = (SELECT "id" FROM "communities" LIMIT 1);`);
    expect(await problems(copy)).toEqual([
      'the rules that keep the ledger append-only are missing',
      'circles whose member count is wrong',
    ]);
  });
});
