-- Circles (Phase 2): why a circle was turned down, and the indexes the browse and People lists use.
ALTER TABLE "communities" ADD COLUMN "reviewNote" TEXT;

CREATE INDEX "communities_city_discover" ON "communities" ("cityId", "status", "memberCount" DESC, "id" DESC);
CREATE INDEX "communities_discover" ON "communities" ("status", "memberCount" DESC, "id" DESC);
CREATE INDEX "community_members_roster" ON "community_members" ("communityId", "status", "joinedAt");

-- One live circle per name per city, in any letter case: two people creating the same circle at the same moment cannot both win.
CREATE UNIQUE INDEX "communities_name_per_city" ON "communities" ("cityId", lower("name")) WHERE "status" IN ('PENDING', 'APPROVED');
