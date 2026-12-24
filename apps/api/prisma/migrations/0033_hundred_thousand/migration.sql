-- What 100,000 members showed (src/dev/load/profile.ts --people 100000).

-- The comments of a post, oldest first. The index on ("postId", "parentId", "createdAt", "id") finds them but
-- does not put them in order: Postgres does not see that "parentId" IS NULL is one single value. So it
-- read every comment of a popular post, and every member to go with them, for each page.
CREATE INDEX "comments_of_post" ON "comments" ("postId", "createdAt", "id")
  WHERE "parentId" IS NULL AND "deletedAt" IS NULL;
CREATE INDEX "comments_of_plan" ON "comments" ("planId", "createdAt", "id")
  WHERE "parentId" IS NULL AND "deletedAt" IS NULL;

-- "Recommended", the feed Home opens with: the posts of the last month, most liked first. Every page
-- sorted a month of the whole city. "createdAt" is last so that older posts are passed over inside the
-- index, without looking them up.
CREATE INDEX "posts_city_liked" ON "posts" ("cityId", "likeCount" DESC, "id" DESC, "createdAt")
  WHERE "deletedAt" IS NULL;
CREATE INDEX "posts_circle_liked" ON "posts" ("communityId", "likeCount" DESC, "id" DESC, "createdAt")
  WHERE "deletedAt" IS NULL AND "communityId" IS NOT NULL;
CREATE INDEX "posts_global_liked" ON "posts" ("likeCount" DESC, "id" DESC, "createdAt")
  WHERE "isGlobal" AND "deletedAt" IS NULL;

-- Made for a Home without circles. Since circles are in it, nothing can use them.
DROP INDEX "posts_home_latest";
DROP INDEX "posts_home_global";
DROP INDEX "posts_home_top";

-- Nothing reads these. The first two cost the most: a change of an indexed column writes a new entry in
-- every index of the table, for each person seen and for each message sent. The others are one more entry
-- for every message, every notification and every event; ("senderId", "clientId") finds a sender's messages
-- and notifications_unread the unread ones.
DROP INDEX "users_lastActiveAt_idx";
DROP INDEX "conversations_lastMessageAt_idx";
DROP INDEX "messages_senderId_createdAt_idx";
DROP INDEX "notifications_userId_readAt_idx";
DROP INDEX "events_isFeatured_startsAt_idx";

-- Rows that change all the time (last message, last read) get room to change where they are.
ALTER TABLE "conversations" SET (fillfactor = 80);
ALTER TABLE "conversation_members" SET (fillfactor = 85);

-- Postgres tidies a table when a fifth of it is dead, and learns its new shape when a tenth is new. In a
-- table with fifty million rows that is weeks. These grow or change fastest.
DO $$
DECLARE
  name text;
BEGIN
  FOREACH name IN ARRAY ARRAY['users', 'sessions', 'messages', 'conversation_members', 'notifications',
                              'posts', 'post_likes', 'comments', 'meet_swipes', 'registrations']
  LOOP
    EXECUTE format(
      'ALTER TABLE %I SET (autovacuum_vacuum_scale_factor = 0.02, autovacuum_analyze_scale_factor = 0.02,
                           autovacuum_vacuum_insert_scale_factor = 0.05)', name);
  END LOOP;
END $$;
