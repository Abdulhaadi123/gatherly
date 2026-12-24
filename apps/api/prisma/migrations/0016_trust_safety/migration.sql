-- Member ratings behind the trust score: one per pair, changed in place.
CREATE TABLE "trust_ratings" (
  "raterId" UUID NOT NULL,
  "rateeId" UUID NOT NULL,
  "score" SMALLINT NOT NULL,
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMPTZ(3) NOT NULL,
  CONSTRAINT "trust_ratings_pkey" PRIMARY KEY ("raterId", "rateeId"),
  CONSTRAINT "trust_ratings_score_range" CHECK ("score" BETWEEN 1 AND 5),
  CONSTRAINT "trust_ratings_not_self" CHECK ("raterId" <> "rateeId"),
  CONSTRAINT "trust_ratings_raterId_fkey" FOREIGN KEY ("raterId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "trust_ratings_rateeId_fkey" FOREIGN KEY ("rateeId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "trust_ratings_rateeId_idx" ON "trust_ratings"("rateeId");
CREATE INDEX "trust_ratings_raterId_createdAt_idx" ON "trust_ratings"("raterId", "createdAt");

ALTER TABLE "users" ADD COLUMN "trustCount" INTEGER NOT NULL DEFAULT 0, ADD COLUMN "mutedUntil" TIMESTAMPTZ(3);

-- The score is the ratings above; the old list of score changes was never written.
DROP TABLE "trust_events";

-- The selfie is thrown away once somebody has looked at it, and one check waits at a time.
ALTER TABLE "face_verifications" ALTER COLUMN "selfieKey" DROP NOT NULL;
CREATE UNIQUE INDEX "face_verifications_one_pending" ON "face_verifications"("userId") WHERE "status" = 'PENDING';

-- Asking for a suspension or ban to be looked at again.
CREATE TABLE "appeals" (
  "id" UUID NOT NULL,
  "userId" UUID NOT NULL,
  "message" TEXT NOT NULL,
  "status" "ReviewStatus" NOT NULL DEFAULT 'PENDING',
  "reply" TEXT,
  "reviewedById" UUID,
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "reviewedAt" TIMESTAMPTZ(3),
  CONSTRAINT "appeals_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "appeals_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "appeals_reviewedById_fkey" FOREIGN KEY ("reviewedById") REFERENCES "admin_users"("id") ON DELETE SET NULL ON UPDATE CASCADE
);
CREATE INDEX "appeals_status_createdAt_idx" ON "appeals"("status", "createdAt");
CREATE INDEX "appeals_userId_idx" ON "appeals"("userId");
CREATE UNIQUE INDEX "appeals_one_pending" ON "appeals"("userId") WHERE "status" = 'PENDING';

-- Reviews were saved without ever updating the host's rating: work it out for the ones already there.
UPDATE "users" AS u SET "hostRatingAvg" = r."average", "hostRatingCount" = r."total"
FROM (
  SELECT "hostId", ROUND(AVG("rating"), 2) AS "average", COUNT(*) AS "total"
  FROM "event_reviews" GROUP BY "hostId"
) AS r
WHERE u."id" = r."hostId";
