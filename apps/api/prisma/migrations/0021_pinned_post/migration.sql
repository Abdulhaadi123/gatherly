-- The post the team keeps on top of "Global posts": the one pinned last.
ALTER TABLE "posts" ADD COLUMN "pinnedAt" TIMESTAMPTZ(3);
CREATE INDEX "posts_pinned" ON "posts"("pinnedAt" DESC) WHERE "pinnedAt" IS NOT NULL;
