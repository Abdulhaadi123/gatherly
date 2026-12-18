-- Plans (Phase 2): the two ways plans are listed (a city's plans, a circle's plans), newest first.
CREATE INDEX plans_city_feed ON "plans" ("cityId", "createdAt" DESC, "id" DESC)
  WHERE "status" = 'ACTIVE' AND "communityId" IS NULL;
CREATE INDEX plans_circle_feed ON "plans" ("communityId", "createdAt" DESC, "id" DESC)
  WHERE "status" = 'ACTIVE' AND "communityId" IS NOT NULL;
