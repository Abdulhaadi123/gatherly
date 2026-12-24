-- Lists as they are read once there is a year of data (measured with src/dev/load/profile.ts).

-- Postgres assumes a spinning disk, where a jump costs four times a step, and then reads whole tables
-- instead of using an index. On SSDs, where this runs, a jump costs about as much as a step.
DO $$
BEGIN
  EXECUTE format('ALTER DATABASE %I SET random_page_cost = 1.1', current_database());
EXCEPTION WHEN insufficient_privilege THEN
  RAISE NOTICE 'Set random_page_cost = 1.1 in the database''s own settings: this user may not.';
END $$;

-- Plans are listed newest first. Ordered by expiry, a page meant sorting every plan of the city.
CREATE INDEX "plans_cityId_status_createdAt_id_idx" ON "plans" ("cityId", "status", "createdAt" DESC, "id" DESC);
DROP INDEX "plans_cityId_status_expiresAt_idx";

-- Past events, whatever became of them, latest first.
CREATE INDEX "events_cityId_startsAt_idx" ON "events" ("cityId", "startsAt" DESC);

-- What was deleted, for the housekeeping that erases it after 30 days.
CREATE INDEX "posts_deleted" ON "posts" ("deletedAt") WHERE "deletedAt" IS NOT NULL;
CREATE INDEX "comments_deleted" ON "comments" ("deletedAt") WHERE "deletedAt" IS NOT NULL;
CREATE INDEX "messages_deleted" ON "messages" ("deletedAt") WHERE "deletedAt" IS NOT NULL;

-- (cityId, status, lastActiveAt) starts with the same two columns.
DROP INDEX "users_cityId_status_idx";
