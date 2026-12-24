-- A circle talks in its posts and its voice room; it has no group chat of its own any more.
DELETE FROM "conversations" WHERE "type" = 'COMMUNITY';
ALTER TABLE "conversations" DROP COLUMN "communityId";

-- Postgres cannot take a value out of an enum, so the type is made again. The partial indexes name it.
DROP INDEX conversations_one_per_event;
DROP INDEX conversations_one_per_plan;
CREATE TYPE "ConversationType_new" AS ENUM ('DIRECT', 'GROUP', 'EVENT', 'PLAN');
ALTER TABLE "conversations" ALTER COLUMN "type" TYPE "ConversationType_new" USING ("type"::text::"ConversationType_new");
DROP TYPE "ConversationType";
ALTER TYPE "ConversationType_new" RENAME TO "ConversationType";
CREATE UNIQUE INDEX conversations_one_per_event ON "conversations" ("eventId") WHERE "type" = 'EVENT';
CREATE UNIQUE INDEX conversations_one_per_plan ON "conversations" ("planId") WHERE "type" = 'PLAN';
