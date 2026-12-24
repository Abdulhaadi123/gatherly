import type { Client } from 'pg';

/** How much of everything. The default is roughly the app after a year with 20,000 members. */
export interface CrowdSize {
  people: number;
  circles: number;
  events: number;
  posts: number;
  plans: number;
  chats: number;
  messagesPerChat: number;
}
export const YEAR_ONE: CrowdSize = {
  people: 20_000,
  circles: 300,
  events: 3_000,
  posts: 40_000,
  plans: 4_000,
  chats: 10_000,
  messagesPerChat: 20,
};

/** The same app with more or fewer members: everything grows with them. */
export function crowdOf(people: number): CrowdSize {
  const times = (amount: number) => Math.ceil((amount * people) / YEAR_ONE.people);
  return {
    people,
    circles: times(YEAR_ONE.circles),
    events: times(YEAR_ONE.events),
    posts: times(YEAR_ONE.posts),
    plans: times(YEAR_ONE.plans),
    chats: times(YEAR_ONE.chats),
    messagesPerChat: YEAR_ONE.messagesPerChat,
  };
}

/** Every made-up person's address ends like this, so they can be told apart and removed again. */
export const CROWD_EMAIL = '@load.invalid';

/** One of the numbered rows of a helper table, by chance; `skew` above 1 prefers the first ones. */
const pick = (rows: number, skew = 1) => `(1 + floor(power(random(), ${skew}) * ${rows}))::int`;

/**
 * Fills a database with a believable crowd: a few cities hold most people, a few circles and posts are
 * very popular, half of the events are over. Written as sets, so half a million rows take seconds.
 * Needs the reference data (cities), an empty staging database, and one connection of its own.
 */
export async function seedCrowd(db: Client, size: CrowdSize = YEAR_ONE): Promise<void> {
  const run = (sql: string) => db.query(sql);

  await run(`
    CREATE FUNCTION pg_temp.id_at(at timestamptz) RETURNS uuid LANGUAGE sql VOLATILE AS $$
      -- UUID v7: the time first, as the app writes them, because lists are sorted by id.
      SELECT (lpad(to_hex((extract(epoch FROM at) * 1000)::bigint), 12, '0') || '7' ||
              substr(md5(random()::text), 1, 3) || '8' || substr(md5(random()::text), 1, 15))::uuid
    $$;
    CREATE TEMP TABLE c_cities AS
      SELECT row_number() OVER (ORDER BY "name")::int AS n, "id", "latitude", "longitude" FROM "cities";
    CREATE UNIQUE INDEX ON c_cities (n);`);
  const cities = Number((await run('SELECT count(*) FROM c_cities')).rows[0].count);

  await run(`
    CREATE TEMP TABLE c_people AS
      SELECT n, pg_temp.id_at(at) AS id, at, ${pick(cities, 3)} AS city, 1 + (random() < 0.5)::int AS sex
      FROM (SELECT n, now() - random() * interval '365 days' AS at
            FROM generate_series(1, ${size.people}) n) g;
    CREATE UNIQUE INDEX ON c_people (n);
    CREATE INDEX ON c_people (city, n);
    ANALYZE c_people;
    INSERT INTO "users" ("id", "email", "emailVerifiedAt", "status", "tier", "displayName", "bio",
        "dateOfBirth", "gender", "cityId", "latitude", "longitude", "profileCompletion",
        "onboardingCompletedAt", "approvedAt", "lastActiveAt", "createdAt", "updatedAt", "eventDigestAt")
      SELECT p.id, 'person-' || p.n || '${CROWD_EMAIL}', p.at, 'ACTIVE', 1, 'Person ' || p.n,
             'Made up for a load test.', date '1985-01-01' + (random() * 7000)::int,
             (ARRAY['MALE','FEMALE'])[p.sex]::"Gender", c."id",
             c."latitude" + random() * 0.2 - 0.1, c."longitude" + random() * 0.2 - 0.1, 80,
             p.at, p.at, now() - random() * random() * interval '60 days', p.at, p.at, now()
      FROM c_people p JOIN c_cities c ON c.n = p.city;
    INSERT INTO "user_settings" ("userId", "updatedAt") SELECT id, at FROM c_people;
    INSERT INTO "user_photos" ("id", "userId", "key", "position", "isMain", "status")
      SELECT gen_random_uuid(), id, 'load/' || n || '-' || i || '.jpg', i, i = 0, 'APPROVED'
      FROM c_people, generate_series(0, 1) i;
    INSERT INTO "connections" ("id", "requesterId", "addresseeId", "status", "createdAt", "respondedAt")
      SELECT pg_temp.id_at(greatest(a.at, b.at)), a.id, b.id, 'ACCEPTED', now(), now()
      FROM (SELECT DISTINCT least(x, y) AS x, greatest(x, y) AS y
            FROM (SELECT ${pick(size.people)} AS x, ${pick(size.people)} AS y
                  FROM generate_series(1, ${size.people * 6})) r WHERE x <> y) f
      JOIN c_people a ON a.n = f.x JOIN c_people b ON b.n = f.y;
    INSERT INTO "blocks" ("blockerId", "blockedId")
      SELECT a.id, b.id FROM (SELECT DISTINCT ${pick(size.people)} AS x, ${pick(size.people)} AS y
        FROM generate_series(1, ${Math.ceil(size.people / 20)})) r
      JOIN c_people a ON a.n = r.x JOIN c_people b ON b.n = r.y WHERE a.n <> b.n;`);

  await run(`
    CREATE TEMP TABLE c_circles AS
      SELECT n, pg_temp.id_at(now() - random() * interval '300 days') AS id, ${pick(cities, 3)} AS city,
             ${pick(size.people)} AS owner
      FROM generate_series(1, ${size.circles}) n;
    CREATE UNIQUE INDEX ON c_circles (n);
    INSERT INTO "communities" ("id", "name", "description", "category", "coverKey", "status", "cityId",
        "createdById", "approvedAt", "updatedAt")
      SELECT k.id, 'Circle ' || k.n, 'A circle made up for a load test.',
             (enum_range(NULL::"CommunityCategory"))[${pick(12)}], 'load/cover.jpg', 'APPROVED', c."id",
             p.id, now(), now()
      FROM c_circles k JOIN c_cities c ON c.n = k.city JOIN c_people p ON p.n = k.owner;
    INSERT INTO "community_members" ("communityId", "userId", "role", "status", "joinedAt")
      SELECT k.id, p.id, 'OWNER', 'ACTIVE', now() - interval '300 days'
      FROM c_circles k JOIN c_people p ON p.n = k.owner;
    INSERT INTO "community_members" ("communityId", "userId", "status", "joinedAt")
      SELECT k.id, p.id, 'ACTIVE', now() - random() * interval '200 days'
      FROM (SELECT ${pick(size.circles, 2)} AS k, ${pick(size.people)} AS p
            FROM generate_series(1, ${size.people * 5})) r
      JOIN c_circles k ON k.n = r.k JOIN c_people p ON p.n = r.p
      ON CONFLICT DO NOTHING;
    UPDATE "communities" k SET "memberCount" = m.count
      FROM (SELECT "communityId", count(*) FROM "community_members" GROUP BY 1) m
      WHERE m."communityId" = k."id";`);

  await run(`
    CREATE TEMP TABLE c_events AS
      SELECT n, pg_temp.id_at(now() - interval '1 day' - random() * interval '30 days') AS id,
             date_trunc('hour', now()) + interval '2 days' + (random() * 90 - 60) * interval '1 day' AS starts,
             ${pick(cities, 3)} AS city, ${pick(size.people, 2)} AS host, ${pick(size.circles, 2)} AS circle
      FROM generate_series(1, ${size.events}) n;
    CREATE UNIQUE INDEX ON c_events (n);
    INSERT INTO "events" ("id", "hostId", "communityId", "cityId", "title", "description", "coverKey",
        "category", "startsAt", "endsAt", "areaText", "venueText", "capacity", "status", "updatedAt")
      SELECT e.id, p.id, CASE WHEN e.n % 3 = 0 THEN k.id END, c."id", 'Event ' || e.n,
             'Made up for a load test.', 'load/cover.jpg',
             (enum_range(NULL::"EventCategory"))[${pick(8)}], e.starts, e.starts + interval '2 hours',
             'Area ' || e.n % 40, 'Hall ' || e.n % 90, 200,
             'PUBLISHED', now()
      FROM c_events e JOIN c_cities c ON c.n = e.city JOIN c_people p ON p.n = e.host
      JOIN c_circles k ON k.n = e.circle;
    INSERT INTO "registrations" ("id", "eventId", "userId", "status", "requestedAt", "confirmedAt")
      SELECT gen_random_uuid(), e.id, p.id,
             (CASE WHEN e.starts < now() THEN 'ATTENDED' ELSE 'CONFIRMED' END)::"RegistrationStatus",
             now() - interval '2 days', now() - interval '2 days'
      FROM (SELECT ${pick(size.events)} AS e, ${pick(size.people)} AS p
            FROM generate_series(1, ${size.events * 20})) r
      JOIN c_events e ON e.n = r.e JOIN c_people p ON p.n = r.p AND p.n <> e.host
      ON CONFLICT DO NOTHING;
    UPDATE "events" e SET "attendeeCount" = r.count
      FROM (SELECT "eventId", count(*) FROM "registrations" GROUP BY 1) r WHERE r."eventId" = e."id";`);

  await run(`
    CREATE TEMP TABLE c_posts AS
      SELECT n, pg_temp.id_at(at) AS id, at, author, circle FROM (
        SELECT n, now() - random() * random() * interval '300 days' AS at, ${pick(size.people, 2)} AS author,
               ${pick(size.circles, 2)} AS circle
        FROM generate_series(1, ${size.posts}) n) g;
    CREATE UNIQUE INDEX ON c_posts (n);
    INSERT INTO "posts" ("id", "authorId", "communityId", "cityId", "body", "isAnonymous", "createdAt", "updatedAt")
      SELECT o.id, p.id, CASE WHEN o.n % 2 = 0 THEN k.id END,
             CASE WHEN o.n % 2 = 1 THEN c."id" END, 'Post number ' || o.n || ' of the load test.',
             o.n % 10 = 1, o.at, o.at
      FROM c_posts o JOIN c_people p ON p.n = o.author JOIN c_cities c ON c.n = p.city
      JOIN c_circles k ON k.n = o.circle;
    INSERT INTO "post_likes" ("postId", "userId")
      SELECT o.id, p.id FROM (SELECT ${pick(size.posts, 2)} AS o, ${pick(size.people)} AS p
        FROM generate_series(1, ${size.posts * 4})) r
      JOIN c_posts o ON o.n = r.o JOIN c_people p ON p.n = r.p ON CONFLICT DO NOTHING;
    INSERT INTO "comments" ("id", "postId", "authorId", "body", "createdAt")
      SELECT pg_temp.id_at(o.at + interval '1 hour'), o.id, p.id, 'Well said.', o.at + interval '1 hour'
      FROM (SELECT ${pick(size.posts, 2)} AS o, ${pick(size.people)} AS p
        FROM generate_series(1, ${size.posts * 2})) r
      JOIN c_posts o ON o.n = r.o JOIN c_people p ON p.n = r.p;
    UPDATE "posts" o SET "likeCount" = l.count FROM (SELECT "postId", count(*) FROM "post_likes" GROUP BY 1) l
      WHERE l."postId" = o."id";
    UPDATE "posts" o SET "commentCount" = l.count FROM (SELECT "postId", count(*) FROM "comments" GROUP BY 1) l
      WHERE l."postId" = o."id";`);

  await run(`
    CREATE TEMP TABLE c_plans AS
      SELECT n, pg_temp.id_at(now() - random() * interval '20 days') AS id, ${pick(size.people)} AS author
      FROM generate_series(1, ${size.plans}) n;
    CREATE UNIQUE INDEX ON c_plans (n);
    INSERT INTO "plans" ("id", "authorId", "cityId", "activityKey", "title", "friendsOnly", "expiresAt")
      SELECT q.id, p.id, c."id", 'coffee', 'Plan ' || q.n, q.n % 4 = 0,
             now() + (random() * 20 - 10) * interval '1 day'
      FROM c_plans q JOIN c_people p ON p.n = q.author JOIN c_cities c ON c.n = p.city;
    INSERT INTO "plan_participants" ("planId", "userId", "status")
      SELECT q.id, p.id, 'JOINED' FROM (SELECT ${pick(size.plans)} AS q, ${pick(size.people)} AS p
        FROM generate_series(1, ${size.plans * 3})) r
      JOIN c_plans q ON q.n = r.q JOIN c_people p ON p.n = r.p AND p.n <> q.author ON CONFLICT DO NOTHING;`);

  await run(`
    CREATE TEMP TABLE c_chats AS
      SELECT n, pg_temp.id_at(now() - interval '100 days') AS id, a, b, now() - random() * interval '50 days' AS last
      FROM (SELECT row_number() OVER ()::int AS n, a, b FROM (
              SELECT DISTINCT ${pick(size.people, 2)} AS a, ${pick(size.people)} AS b
              FROM generate_series(1, ${size.chats})) d WHERE a < b) g;
    INSERT INTO "conversations" ("id", "type", "directKey", "maxMembers", "lastMessageAt")
      SELECT t.id, 'DIRECT', least(a.id, b.id) || ':' || greatest(a.id, b.id), 2, t.last
      FROM c_chats t JOIN c_people a ON a.n = t.a JOIN c_people b ON b.n = t.b;
    INSERT INTO "conversation_members" ("conversationId", "userId")
      SELECT t.id, p.id FROM c_chats t JOIN c_people p ON p.n IN (t.a, t.b);
    INSERT INTO "messages" ("id", "conversationId", "senderId", "body", "createdAt")
      SELECT pg_temp.id_at(at), id, sender, 'Message ' || i, at
      FROM (SELECT t.id, i, t.last - i * interval '3 hours' AS at, CASE WHEN i % 2 = 0 THEN a.id ELSE b.id END AS sender
            FROM c_chats t JOIN c_people a ON a.n = t.a JOIN c_people b ON b.n = t.b,
                 generate_series(0, ${size.messagesPerChat - 1}) i) m;
    INSERT INTO "notifications" ("id", "userId", "type", "title", "createdAt", "readAt")
      SELECT pg_temp.id_at(r.at), p.id, 'connection.accepted', 'Load test', r.at, CASE WHEN random() < 0.7 THEN now() END
      FROM (SELECT ${pick(size.people)} AS p, now() - random() * interval '80 days' AS at
            FROM generate_series(1, ${size.people * 5})) r JOIN c_people p ON p.n = r.p;
    INSERT INTO "meet_swipes" ("id", "swiperId", "targetId", "direction", "createdAt")
      SELECT pg_temp.id_at(r.at), a.id, b.id, (CASE WHEN random() < 0.4 THEN 'LIKE' ELSE 'PASS' END)::"SwipeDirection", r.at
      FROM (SELECT ${pick(size.people)} AS a, ${pick(size.people)} AS b, now() - random() * interval '80 days' AS at
            FROM generate_series(1, ${size.people * 8})) r
      JOIN c_people a ON a.n = r.a JOIN c_people b ON b.n = r.b WHERE a.n <> b.n ON CONFLICT DO NOTHING;`);

  // The Lounge of every city: everybody who lives there, and a chat that never stops.
  await run(`
    CREATE TEMP TABLE c_lounges AS
      SELECT n, "id" AS city, pg_temp.id_at(now() - interval '360 days') AS id,
             pg_temp.id_at(now() - interval '360 days') AS chat FROM c_cities;
    INSERT INTO "communities" ("id", "name", "description", "category", "coverKey", "status", "cityId",
        "isLounge", "showCreator", "approvedAt", "updatedAt")
      SELECT id, 'Lounge ' || n, 'Everybody of a city, made up for a load test.', 'SOCIAL', 'load/cover.jpg',
             'APPROVED', city, true, false, now(), now() FROM c_lounges;
    INSERT INTO "community_members" ("communityId", "userId", "joinedAt")
      SELECT l.id, p.id, p.at FROM c_lounges l JOIN c_people p ON p.city = l.n;
    UPDATE "communities" k SET "memberCount" = m.count
      FROM (SELECT city, count(*) FROM c_people GROUP BY 1) m JOIN c_lounges l ON l.n = m.city
      WHERE k."id" = l.id;
    INSERT INTO "conversations" ("id", "type", "communityId", "lastMessageAt")
      SELECT chat, 'CIRCLE', id, now() FROM c_lounges;
    INSERT INTO "messages" ("id", "conversationId", "senderId", "body", "createdAt")
      SELECT pg_temp.id_at(m.at), l.chat, p.id, 'Lounge message ' || m.i, m.at
      FROM (SELECT i, now() - random() * interval '30 days' AS at, ${pick(cities, 3)} AS city,
                   ${pick(size.people)} AS person
            FROM generate_series(1, ${size.people}) i) m
      JOIN c_lounges l ON l.n = m.city
      JOIN c_people p ON p.n = m.person;`);

  await run('ANALYZE');
}
