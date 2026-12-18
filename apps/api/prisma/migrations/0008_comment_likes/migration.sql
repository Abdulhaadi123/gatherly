-- Comment likes and replies (Phase 2).
ALTER TABLE "comments" ADD COLUMN "likeCount" INTEGER NOT NULL DEFAULT 0;

CREATE TABLE "comment_likes" (
    "commentId" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "comment_likes_pkey" PRIMARY KEY ("commentId","userId")
);

CREATE INDEX "comment_likes_userId_idx" ON "comment_likes"("userId");

DROP INDEX "comments_postId_createdAt_idx";
CREATE INDEX "comments_postId_parentId_createdAt_id_idx" ON "comments"("postId", "parentId", "createdAt", "id");
CREATE INDEX "comments_parentId_idx" ON "comments"("parentId");

ALTER TABLE "comment_likes" ADD CONSTRAINT "comment_likes_commentId_fkey" FOREIGN KEY ("commentId") REFERENCES "comments"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "comment_likes" ADD CONSTRAINT "comment_likes_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
