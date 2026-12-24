-- What somebody has earned for good, shown on their profile. Badges that follow from other numbers
-- (top-rated host, circle admin, a place on a leaderboard) are worked out and never stored.
CREATE TYPE "BadgeKind" AS ENUM ('MODERATOR', 'FOUNDING_MEMBER', 'SOCIAL_STARTER');
CREATE TABLE "user_badges" (
    "userId" UUID NOT NULL,
    "kind" "BadgeKind" NOT NULL,
    "earnedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "user_badges_pkey" PRIMARY KEY ("userId", "kind")
);
-- How many founding members there are already.
CREATE INDEX "user_badges_kind_idx" ON "user_badges"("kind");
ALTER TABLE "user_badges" ADD CONSTRAINT "user_badges_userId_fkey"
    FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
