-- Feed (Phase 2): one partial index per way the home feed is read, so a page costs the same however many posts exist.
CREATE INDEX posts_home_latest ON "posts" ("cityId", "createdAt" DESC, "id" DESC)
  WHERE "communityId" IS NULL AND "deletedAt" IS NULL;
CREATE INDEX posts_home_global ON "posts" ("createdAt" DESC, "id" DESC)
  WHERE "communityId" IS NULL AND "deletedAt" IS NULL AND "isGlobal";
CREATE INDEX posts_home_top ON "posts" ("cityId", "likeCount" DESC, "id" DESC)
  WHERE "communityId" IS NULL AND "deletedAt" IS NULL;
