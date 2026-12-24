-- What a post said before its author changed it. Whoever sees the post may read it.
CREATE TABLE "post_versions" (
    "id" UUID NOT NULL,
    "postId" UUID NOT NULL,
    "body" TEXT NOT NULL,
    "writtenAt" TIMESTAMPTZ(3) NOT NULL,
    CONSTRAINT "post_versions_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "post_versions_postId_writtenAt_idx" ON "post_versions"("postId", "writtenAt");
ALTER TABLE "post_versions" ADD CONSTRAINT "post_versions_postId_fkey"
    FOREIGN KEY ("postId") REFERENCES "posts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- A deleted post that people answered stays for its comments, without its author.
ALTER TABLE "posts" ADD COLUMN "authorLeftAt" TIMESTAMPTZ(3), ADD COLUMN "emptiedAt" TIMESTAMPTZ(3);
-- Only those housekeeping still has to empty, however many there have been.
CREATE INDEX "posts_author_left" ON "posts" ("authorLeftAt")
    WHERE "authorLeftAt" IS NOT NULL AND "emptiedAt" IS NULL;

-- A plan whose author wants no more answers.
ALTER TABLE "plans" ADD COLUMN "closedAt" TIMESTAMPTZ(3);

-- A plan is for everybody in the city unless its author keeps it to friends.
ALTER TABLE "plans" ALTER COLUMN "friendsOnly" SET DEFAULT false;
