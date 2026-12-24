import { execFileSync } from 'node:child_process';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import { pg_trgm } from '@electric-sql/pglite/contrib/pg_trgm';

/**
 * Runs every SQL migration, in order, on a real Postgres engine (PGlite, in
 * memory, no Docker needed) and proves the database rules actually hold.
 */
const MIGRATIONS = join(import.meta.dirname, '../prisma/migrations');

let db: PGlite;

async function rejects(sql: string, constraint: RegExp) {
  await expect(db.query(sql)).rejects.toThrow(constraint);
}

const city = `gen_random_uuid()`;

beforeAll(async () => {
  db = new PGlite({ extensions: { pg_trgm } });
  const folders = readdirSync(MIGRATIONS, { withFileTypes: true })
    .filter((d) => d.isDirectory())
    .map((d) => d.name)
    .sort();
  for (const folder of folders) {
    await db.exec(readFileSync(join(MIGRATIONS, folder, 'migration.sql'), 'utf8'));
  }
}, 60_000);

afterAll(async () => {
  await db.close();
});

async function insertUser(email = 'a@example.com') {
  const { rows } = await db.query<{ id: string }>(
    `INSERT INTO users (id, email, "displayName", "updatedAt")
     VALUES (gen_random_uuid(), $1, 'Test', now()) RETURNING id`,
    [email],
  );
  return rows[0]!.id;
}

describe('migrations', () => {
  it('apply cleanly and create the whole schema', async () => {
    const { rows } = await db.query<{ n: number }>(
      `SELECT count(*)::int AS n FROM information_schema.tables WHERE table_schema = 'public'`,
    );
    expect(rows[0]!.n).toBeGreaterThanOrEqual(60);
  });

  it('end in exactly the tables, columns and indexes the Prisma schema describes', async () => {
    const root = join(import.meta.dirname, '..');
    const wanted = execFileSync(
      process.execPath,
      [
        join(root, 'node_modules/prisma/build/index.js'),
        ...['migrate', 'diff', '--from-empty', '--to-schema', 'prisma/schema', '--script'],
      ],
      { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] },
    );
    const fresh = new PGlite({ extensions: { pg_trgm } });
    try {
      await fresh.exec(wanted);
      const columns = `
        SELECT table_name || '.' || column_name || ' ' || udt_name || ' ' || is_nullable AS line
        FROM information_schema.columns WHERE table_schema = 'public' ORDER BY 1`;
      const lines = async (on: PGlite, sql: string) =>
        (await on.query<{ line: string }>(sql)).rows.map((r) => r.line);
      expect(await lines(db, columns)).toEqual(await lines(fresh, columns));

      const labels = `
        SELECT t.typname || '.' || e.enumlabel AS line
        FROM pg_enum e JOIN pg_type t ON t.oid = e.enumtypid ORDER BY 1`;
      expect(await lines(db, labels)).toEqual(await lines(fresh, labels));

      // The migrations add partial and trigram indexes Prisma cannot write; none may be missing.
      const indexes = `
        SELECT replace(regexp_replace(indexdef, '^CREATE (UNIQUE )?INDEX \\S+ ', '\\1'), ' NULLS LAST', '') AS line
        FROM pg_indexes WHERE schemaname = 'public' ORDER BY 1`;
      const made = new Set(await lines(db, indexes));
      expect((await lines(fresh, indexes)).filter((line) => !made.has(line))).toEqual([]);
    } finally {
      await fresh.close();
    }
  }, 180_000);
});

describe('indexes', () => {
  /** Rows of these are blanked or closed, never deleted, so nothing ever has to look back at them. */
  const KEPT = [
    ...['users', 'admin_users', 'cities', 'skills', 'interests', 'prompt_questions'],
    ...['communities', 'events', 'payouts'],
  ];

  it('find what points at a row before that row is deleted', async () => {
    // Without one, Postgres reads the whole table for every single row that goes.
    const { rows } = await db.query<{ line: string }>(
      `SELECT c.conrelid::regclass || '.' || a.attname AS line
       FROM pg_constraint c
       JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = c.conkey[1]
       WHERE c.contype = 'f' AND NOT (c.confrelid::regclass::text = ANY($1))
         AND NOT EXISTS (
           SELECT 1 FROM pg_index i
           WHERE i.indrelid = c.conrelid AND i.indkey[0] = c.conkey[1]
             AND (i.indpred IS NULL
               OR pg_get_expr(i.indpred, i.indrelid) = format('(%I IS NOT NULL)', a.attname)))
       ORDER BY 1`,
      [KEPT],
    );
    expect(rows.map((row) => row.line)).toEqual([]);
  });
});

describe('users', () => {
  it('stores emails lower-cased only', async () => {
    await rejects(
      `INSERT INTO users (id, email, "displayName", "updatedAt")
       VALUES (gen_random_uuid(), 'Mixed@Example.com', 'X', now())`,
      /users_email_lowercase/,
    );
  });

  it('rejects a second account with the same email', async () => {
    await insertUser('dup@example.com');
    await expect(insertUser('dup@example.com')).rejects.toThrow(/duplicate key|unique/i);
  });

  it('allows only one main photo per user', async () => {
    const userId = await insertUser('photos@example.com');
    const photo = (pos: number) =>
      db.query(
        `INSERT INTO user_photos (id, "userId", key, position, "isMain")
         VALUES (gen_random_uuid(), '${userId}', 'k${pos}', ${pos}, true)`,
      );
    await photo(0);
    await expect(photo(1)).rejects.toThrow(/user_photos_one_main/);
  });

  it('allows at most 6 photo slots', async () => {
    const userId = await insertUser('slots@example.com');
    await rejects(
      `INSERT INTO user_photos (id, "userId", key, position)
       VALUES (gen_random_uuid(), '${userId}', 'k', 6)`,
      /user_photos_position_range/,
    );
  });

  it('forbids connecting with yourself', async () => {
    const userId = await insertUser('self@example.com');
    await rejects(
      `INSERT INTO connections (id, "requesterId", "addresseeId")
       VALUES (gen_random_uuid(), '${userId}', '${userId}')`,
      /connections_not_self/,
    );
  });
});

describe('events and tickets', () => {
  async function insertEvent() {
    const cityId = (
      await db.query<{ id: string }>(
        `INSERT INTO cities (id, name, country) VALUES (${city}, 'Multan ' || gen_random_uuid(), 'PK') RETURNING id`,
      )
    ).rows[0]!.id;
    const { rows } = await db.query<{ id: string }>(
      `INSERT INTO events (id, "cityId", title, description, "coverKey", category,
                           "startsAt", "endsAt", "areaText", "venueText", "updatedAt")
       VALUES (gen_random_uuid(), '${cityId}', 'Coffee morning', 'Chat and coffee', 'c',
               'SOCIAL', now() + interval '1 day', now() + interval '2 day', 'Cantt', 'Cafe X', now())
       RETURNING id`,
    );
    return rows[0]!.id;
  }

  it('rejects an event that ends before it starts', async () => {
    const cityId = (
      await db.query<{ id: string }>(
        `INSERT INTO cities (id, name, country) VALUES (${city}, 'Lahore ' || gen_random_uuid(), 'PK') RETURNING id`,
      )
    ).rows[0]!.id;
    await rejects(
      `INSERT INTO events (id, "cityId", title, description, "coverKey", category,
                           "startsAt", "endsAt", "areaText", "venueText", "updatedAt")
       VALUES (gen_random_uuid(), '${cityId}', 't', 'd', 'c', 'SOCIAL',
               now() + interval '2 day', now() + interval '1 day', 'a', 'v', now())`,
      /events_end_after_start/,
    );
  });

  it('never lets "who can attend" change after creation', async () => {
    const eventId = await insertEvent();
    await expect(
      db.query(`UPDATE events SET audience = 'WOMEN_ONLY' WHERE id = '${eventId}'`),
    ).rejects.toThrow(/audience cannot be changed/);
    // Other columns remain editable.
    await db.query(`UPDATE events SET title = 'Renamed' WHERE id = '${eventId}'`);
  });

  it('can never sell more tickets than exist', async () => {
    const eventId = await insertEvent();
    await db.query(
      `INSERT INTO ticket_types (id, "eventId", name, "priceMinor", quantity, "soldCount")
       VALUES (gen_random_uuid(), '${eventId}', 'Standard', 50000, 2, 2)`,
    );
    await rejects(
      `INSERT INTO ticket_types (id, "eventId", name, "priceMinor", quantity, "soldCount")
       VALUES (gen_random_uuid(), '${eventId}', 'VIP', 90000, 2, 3)`,
      /ticket_not_oversold/,
    );
  });

  it('keeps the last-seat guard atomic (conditional UPDATE sells exactly the stock)', async () => {
    const eventId = await insertEvent();
    const { rows } = await db.query<{ id: string }>(
      `INSERT INTO ticket_types (id, "eventId", name, "priceMinor", quantity)
       VALUES (gen_random_uuid(), '${eventId}', 'Limited', 50000, 3) RETURNING id`,
    );
    const ticketId = rows[0]!.id;
    const sell = () =>
      db.query(
        `UPDATE ticket_types SET "soldCount" = "soldCount" + 1
         WHERE id = '${ticketId}' AND "soldCount" < quantity RETURNING id`,
      );
    const results = [];
    for (let i = 0; i < 5; i += 1) results.push((await sell()).rows.length);
    expect(results).toEqual([1, 1, 1, 0, 0]);
  });

  it('only accepts ratings from 1 to 5', async () => {
    await rejects(
      `INSERT INTO event_reviews (id, "eventId", "reviewerId", "hostId", rating)
       VALUES (gen_random_uuid(), gen_random_uuid(), gen_random_uuid(), gen_random_uuid(), 6)`,
      /event_reviews_rating_range/,
    );
  });
});

describe('money', () => {
  const entry = `INSERT INTO ledger_entries (id, account, direction, "amountMinor", reason)
                 VALUES (gen_random_uuid(), 'PLATFORM', 'CREDIT', 7500, 'PLATFORM_FEE')
                 RETURNING id`;

  it('accepts a ledger entry but refuses edits, deletes and truncate', async () => {
    const { rows } = await db.query<{ id: string }>(entry);
    const id = rows[0]!.id;

    await expect(
      db.query(`UPDATE ledger_entries SET "amountMinor" = 1 WHERE id = '${id}'`),
    ).rejects.toThrow(/append-only/);
    await expect(db.query(`DELETE FROM ledger_entries WHERE id = '${id}'`)).rejects.toThrow(
      /append-only/,
    );
    await expect(db.query(`TRUNCATE ledger_entries`)).rejects.toThrow(/append-only/);

    const { rows: still } = await db.query(`SELECT 1 FROM ledger_entries WHERE id = '${id}'`);
    expect(still).toHaveLength(1);
  });

  it('refuses zero or negative amounts', async () => {
    await rejects(
      `INSERT INTO ledger_entries (id, account, direction, "amountMinor", reason)
       VALUES (gen_random_uuid(), 'PLATFORM', 'CREDIT', 0, 'PLATFORM_FEE')`,
      /ledger_amount_positive/,
    );
    await rejects(
      `INSERT INTO payments (id, "userId", purpose, "amountMinor", provider, "updatedAt")
       VALUES (gen_random_uuid(), gen_random_uuid(), 'TICKET', -5, 'MANUAL_BANK', now())`,
      /payments_amount_positive/,
    );
  });

  it('refuses a second payment with the same bank reference', async () => {
    const userId = await insertUser('payer@example.com');
    const pay = () =>
      db.query(
        `INSERT INTO payments (id, "userId", purpose, "amountMinor", provider, "providerRef", "updatedAt")
         VALUES (gen_random_uuid(), '${userId}', 'TICKET', 50000, 'MANUAL_BANK', 'TXN-123', now())`,
      );
    await pay();
    await expect(pay()).rejects.toThrow(/duplicate key|unique/i);
  });
});

describe('other rules', () => {
  it('a poll must belong to exactly one post or message', async () => {
    await rejects(`INSERT INTO polls (id) VALUES (gen_random_uuid())`, /polls_exactly_one_parent/);
  });

  it('a match is stored once with the smaller id first', async () => {
    await rejects(
      `INSERT INTO matches (id, "userAId", "userBId", "conversationId")
       VALUES (gen_random_uuid(),
               'ffffffff-ffff-ffff-ffff-ffffffffffff',
               '00000000-0000-0000-0000-000000000001',
               gen_random_uuid())`,
      /matches_ordered_pair/,
    );
  });

  it('keeps group chats within 2 to 50 members', async () => {
    await rejects(
      `INSERT INTO conversations (id, type, "maxMembers") VALUES (gen_random_uuid(), 'GROUP', 51)`,
      /conversations_max_members/,
    );
  });

  it('finds events by a few typed letters (trigram search)', async () => {
    const { rows } = await db.query<{ n: number }>(
      `SELECT count(*)::int AS n FROM events WHERE title ILIKE '%ffee%'`,
    );
    expect(rows[0]!.n).toBeGreaterThan(0);
  });

  it('allow one Lounge in a city, and only a Lounge without somebody who made it', async () => {
    const { rows } = await db.query<{ id: string }>(
      `INSERT INTO cities (id, name, country) VALUES (gen_random_uuid(), 'Lounge Town', 'PK') RETURNING id`,
    );
    const circle = (name: string, isLounge: boolean) =>
      `INSERT INTO communities (id, name, description, category, "coverKey", "cityId", "isLounge", "updatedAt")
       VALUES (gen_random_uuid(), '${name}', 'x', 'SOCIAL', 'k', '${rows[0]!.id}', ${isLounge}, now())`;
    await db.query(circle('Lounge One', true));
    await rejects(circle('Lounge Two', true), /communities_one_lounge/);
    await rejects(circle('Nobody made this', false), /communities_creator/);
  });
});
