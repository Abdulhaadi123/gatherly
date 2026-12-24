/**
 * Prepares a staging database for `run.js`: a year of made-up members, and a file with sign-ins for
 * some of them. Refuses a database with real members in it.
 *
 *   DATABASE_URL=... JWT_ACCESS_SECRET=... node dist/dev/load/seed.js --people 10000 --out cast.json
 */
import { writeFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import pg from 'pg';
import { prepare } from './prepare.js';

const { values } = parseArgs({
  options: { people: { type: 'string', default: '10000' }, out: { type: 'string' } },
});
const { DATABASE_URL, JWT_ACCESS_SECRET } = process.env;
if (!DATABASE_URL || !JWT_ACCESS_SECRET || !values.out)
  throw new Error('Needs DATABASE_URL, JWT_ACCESS_SECRET and --out.');

const db = new pg.Client({ connectionString: DATABASE_URL });
await db.connect();
try {
  const cast = await prepare(db, {
    people: Number(values.people),
    jwtSecret: JWT_ACCESS_SECRET,
  });
  writeFileSync(values.out, JSON.stringify(cast), { mode: 0o600 });
  console.log(`${cast.people.length} people are signed in. Delete ${values.out} after the test.`);
} finally {
  await db.end();
}
