-- Pictures and clips from an event become posts linked to that event, so they are in the feed as well
-- as on the event's page, and can be liked, answered, reported and taken down like any other post.
INSERT INTO "posts" ("id", "authorId", "cityId", "body", "linkedEventId", "createdAt", "updatedAt")
SELECT p."id", p."userId", e."cityId", '', p."eventId", p."createdAt", p."createdAt"
FROM "event_photos" p JOIN "events" e ON e."id" = p."eventId"
WHERE p."status" = 'APPROVED';
INSERT INTO "post_images" ("id", "postId", "key", "position")
SELECT gen_random_uuid(), p."id", p."key", 0
FROM "event_photos" p WHERE p."status" = 'APPROVED';
DROP TABLE "event_photos";

-- Never written: a circle's gallery is made of the pictures of its events.
DROP TABLE "community_photos";

CREATE INDEX "posts_linkedEventId_id_idx" ON "posts"("linkedEventId", "id" DESC);

-- "Global posts" is read newest first for the whole country, and few posts are in it.
CREATE INDEX "posts_global" ON "posts"("createdAt" DESC, "id" DESC) WHERE "isGlobal" AND "deletedAt" IS NULL;

-- What people write about an event can be reported.
ALTER TYPE "ReportTarget" ADD VALUE 'REVIEW';
