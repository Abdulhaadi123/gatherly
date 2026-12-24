import { randomUUID } from 'node:crypto';
import { SignJWT } from 'jose';
import type { Client } from 'pg';
import { CROWD_EMAIL, type CrowdSize, YEAR_ONE, seedCrowd } from './crowd.js';

/** Who takes part in a load test, written to a file the runner reads. Holds sign-in tokens: keep it private. */
export interface Cast {
  people: { id: string; token: string }[];
  /** Two people of `people` who share a chat, by position. */
  chats: { id: string; a: number; b: number }[];
  /** Everybody wants a seat here. */
  rush: { eventId: string; seats: number };
}

const TOKEN_HOURS = 8;

/**
 * Fills the database and signs people in. Only where nobody real lives: it stops if it finds a member
 * it did not make up itself.
 */
export async function prepare(
  db: Client,
  options: { people: number; jwtSecret: string; size?: CrowdSize },
): Promise<Cast> {
  const known = await db.query(
    `SELECT count(*) FILTER (WHERE "email" NOT LIKE $1)::int AS real, count(*)::int AS total FROM "users"`,
    [`%${CROWD_EMAIL}`],
  );
  if (known.rows[0].real > 0)
    throw new Error('This database has real members. Nothing was changed.');
  if (known.rows[0].total === 0) await seedCrowd(db, options.size ?? YEAR_ONE);

  const chats = await db.query<{ id: string; a: string; b: string }>(
    `SELECT "conversationId" AS id, min("userId"::text) AS a, max("userId"::text) AS b
     FROM "conversation_members" JOIN "conversations" c ON c."id" = "conversationId"
     WHERE c."type" = 'DIRECT' AND NOT EXISTS (
       SELECT 1 FROM "blocks" x JOIN "conversation_members" m ON m."userId" = x."blockerId" AND m."conversationId" = c."id"
       JOIN "conversation_members" o ON o."userId" = x."blockedId" AND o."conversationId" = c."id")
     GROUP BY 1 LIMIT $1`,
    [Math.ceil(options.people / 2)],
  );
  // Only friends may write to each other.
  await db.query(
    `INSERT INTO "connections" ("id", "requesterId", "addresseeId", "status", "respondedAt")
     SELECT gen_random_uuid(), a, b, 'ACCEPTED', now() FROM unnest($1::uuid[], $2::uuid[]) AS t(a, b)
     WHERE NOT EXISTS (SELECT 1 FROM "connections" c
       WHERE (c."requesterId", c."addresseeId") IN ((a, b), (b, a)))`,
    [chats.rows.map((c) => c.a), chats.rows.map((c) => c.b)],
  );
  const others = await db.query<{ id: string }>(
    `SELECT "id" FROM "users" WHERE "status" = 'ACTIVE' ORDER BY random() LIMIT $1`,
    [options.people],
  );
  const ids = [
    ...new Set([...chats.rows.flatMap((c) => [c.a, c.b]), ...others.rows.map((u) => u.id)]),
  ].slice(0, options.people);
  const at = new Map(ids.map((id, position) => [id, position]));

  const sessions = ids.map(() => randomUUID());
  await db.query(
    `INSERT INTO "sessions" ("id", "userId", "tokenHash", "expiresAt")
     SELECT s, u, 'load-' || s, now() + interval '${TOKEN_HOURS} hours' FROM unnest($1::uuid[], $2::uuid[]) AS t(s, u)`,
    [sessions, ids],
  );
  const key = new TextEncoder().encode(options.jwtSecret);
  const people = await Promise.all(
    ids.map(async (id, position) => ({
      id,
      token: await new SignJWT({ sid: sessions[position]! })
        .setProtectedHeader({ alg: 'HS256' })
        .setSubject(id)
        .setIssuer('gatherly-api')
        .setAudience('gatherly-app')
        .setIssuedAt()
        .setExpirationTime(`${TOKEN_HOURS}h`)
        .sign(key),
    })),
  );

  const seats = 100;
  const rush = await db.query<{ id: string }>(
    `INSERT INTO "events" ("id", "cityId", "title", "description", "coverKey", "category", "startsAt",
        "endsAt", "areaText", "venueText", "capacity", "updatedAt")
     SELECT gen_random_uuid(), "cityId", 'Rush hour', 'Everybody wants to come.', 'load/cover.jpg', 'SOCIAL',
        now() + interval '5 days', now() + interval '5 days 2 hours', 'Area 1', 'Hall 1', $1, now()
     FROM "users" WHERE "id" = $2 RETURNING "id"`,
    [seats, ids[0]],
  );
  return {
    people,
    chats: chats.rows
      .filter((c) => at.has(c.a) && at.has(c.b))
      .map((c) => ({ id: c.id, a: at.get(c.a)!, b: at.get(c.b)! })),
    rush: { eventId: rush.rows[0]!.id, seats },
  };
}
