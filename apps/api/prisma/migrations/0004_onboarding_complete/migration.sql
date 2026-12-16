-- A profile is only reviewable once the person finished the sign-up steps and sent it for review.
ALTER TABLE "users" ADD COLUMN "onboardingCompletedAt" TIMESTAMPTZ(3);

-- Evidence that the person accepted the terms at sign-up.
ALTER TABLE "users" ADD COLUMN "termsAcceptedAt" TIMESTAMPTZ(3);

-- Anyone already past review had, by definition, finished. (Their terms acceptance was not recorded before this.)
UPDATE "users"
SET "onboardingCompletedAt" = COALESCE("approvedAt", "createdAt")
WHERE "status" <> 'PENDING_APPROVAL';
