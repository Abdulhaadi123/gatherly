import { type GameType, Prisma } from '../../generated/prisma/client.js';
import { uuidAt } from '../../common/utils/uuid-time.js';
import type { RecapNumbers } from './recaps.schemas.js';

/** More than are shown, so that someone who leaves or blocks a reader does not leave a gap. */
const KEPT = 10;

/** What a city recap keeps: numbers and ids, never names. */
export interface RecapPayload {
  numbers: RecapNumbers;
  mostActive: string[];
  champions: { type: GameType; userId: string; wins: number }[];
}

type Db = Pick<Prisma.TransactionClient, '$queryRaw'>;
interface Span {
  from: Date;
  to: Date;
}

/** Rows made within the span: ids carry their time, so this is a range on the primary key. */
const madeIn = (table: string, { from, to }: Span) => {
  const id = Prisma.raw(`${table}."id"`);
  return Prisma.sql`${id} >= ${uuidAt(from)}::uuid AND ${id} < ${uuidAt(to)}::uuid`;
};

/** People of the city who may be named in its recap. */
const nameable = (cityId: string) => Prisma.sql`
  JOIN "users" u ON u."id" = did."userId" AND u."cityId" = ${cityId}::uuid AND u."status" = 'ACTIVE'
  LEFT JOIN "user_settings" s ON s."userId" = u."id"
  WHERE s."weeklyRecap" IS DISTINCT FROM false`;

/** Everything one city's recap says about one week. */
export async function measureCity(db: Db, cityId: string, span: Span): Promise<RecapPayload> {
  const { from, to } = span;
  const [numbers] = await db.$queryRaw<RecapNumbers[]>`
    SELECT
      (SELECT count(*) FROM "users"
        WHERE "cityId" = ${cityId}::uuid AND "status" = 'ACTIVE'
          AND "approvedAt" >= ${from} AND "approvedAt" < ${to})::int AS "newMembers",
      (SELECT count(*) FROM "events"
        WHERE "cityId" = ${cityId}::uuid AND "status" = 'PUBLISHED'
          AND "startsAt" >= ${from} AND "startsAt" < ${to})::int AS "events",
      (SELECT count(*) FROM "registrations" r JOIN "events" e ON e."id" = r."eventId"
        WHERE e."cityId" = ${cityId}::uuid AND e."status" = 'PUBLISHED'
          AND e."startsAt" >= ${from} AND e."startsAt" < ${to}
          AND r."status" IN ('CONFIRMED', 'ATTENDED'))::int AS "guests",
      (SELECT count(*) FROM "posts" p JOIN "users" u ON u."id" = p."authorId"
        WHERE ${madeIn('p', span)} AND u."cityId" = ${cityId}::uuid
          AND p."deletedAt" IS NULL)::int AS "posts",
      (SELECT count(*) FROM "plans" p
        WHERE ${madeIn('p', span)} AND p."cityId" = ${cityId}::uuid
          AND p."status" <> 'CANCELLED')::int AS "plans",
      (SELECT count(*) FROM "game_sessions" g JOIN "users" u ON u."id" = g."createdById"
        WHERE g."status" = 'FINISHED' AND g."updatedAt" >= ${from}
          AND g."endedAt" >= ${from} AND g."endedAt" < ${to}
          AND u."cityId" = ${cityId}::uuid)::int AS "games"`;

  // Being there counts for more than writing about it. Anonymous posts stay anonymous.
  const active = await db.$queryRaw<{ userId: string }[]>`
    SELECT did."userId" FROM (
      SELECT p."authorId" AS "userId", 3 AS points FROM "posts" p
        WHERE ${madeIn('p', span)} AND NOT p."isAnonymous" AND p."deletedAt" IS NULL
      UNION ALL
      SELECT c."authorId", 1 FROM "comments" c
        WHERE ${madeIn('c', span)} AND NOT c."isAnonymous" AND c."deletedAt" IS NULL
      UNION ALL
      SELECT p."authorId", 4 FROM "plans" p
        WHERE ${madeIn('p', span)} AND p."status" <> 'CANCELLED'
      UNION ALL
      SELECT r."userId", 5 FROM "registrations" r JOIN "events" e ON e."id" = r."eventId"
        WHERE e."startsAt" >= ${from} AND e."startsAt" < ${to} AND e."status" = 'PUBLISHED'
          AND r."status" IN ('CONFIRMED', 'ATTENDED')
      UNION ALL
      SELECT e."hostId", 8 FROM "events" e
        WHERE e."startsAt" >= ${from} AND e."startsAt" < ${to} AND e."status" = 'PUBLISHED'
          AND e."hostId" IS NOT NULL
    ) did ${nameable(cityId)}
    GROUP BY did."userId" ORDER BY sum(did.points) DESC, did."userId" LIMIT ${KEPT}`;

  const champions = await db.$queryRaw<RecapPayload['champions']>`
    SELECT DISTINCT ON (won."type") won."type"::text AS "type", won."userId", won."wins" FROM (
      SELECT did."type", did."userId", count(*)::int AS "wins" FROM (
        SELECT g."type", gp."userId" FROM "game_sessions" g
          JOIN "game_players" gp ON gp."sessionId" = g."id" AND gp."result" = 'WIN'
          WHERE g."status" = 'FINISHED' AND g."updatedAt" >= ${from}
            AND g."endedAt" >= ${from} AND g."endedAt" < ${to}
      ) did ${nameable(cityId)}
      GROUP BY did."type", did."userId"
    ) won ORDER BY won."type", won."wins" DESC, won."userId"`;

  return { numbers: numbers!, mostActive: active.map((a) => a.userId), champions };
}

/** A week in which nothing happened is kept, but nobody is woken up for it. */
export const worthTelling = ({ numbers }: RecapPayload): boolean =>
  numbers.events + numbers.posts + numbers.plans + numbers.games > 0;
