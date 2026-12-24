-- A plan has its own conversation, with the same comments (replies, likes, reports) as a post.
ALTER TABLE "comments" ALTER COLUMN "postId" DROP NOT NULL;
ALTER TABLE "comments" ADD COLUMN "planId" UUID;
ALTER TABLE "comments" ADD CONSTRAINT "comments_planId_fkey"
  FOREIGN KEY ("planId") REFERENCES "plans"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- A comment belongs to exactly one of the two.
ALTER TABLE "comments" ADD CONSTRAINT "comments_one_target"
  CHECK (num_nonnulls("postId", "planId") = 1);

CREATE INDEX "comments_planId_parentId_createdAt_id_idx"
  ON "comments"("planId", "parentId", "createdAt", "id");

ALTER TABLE "plans" ADD COLUMN "commentCount" INTEGER NOT NULL DEFAULT 0;
