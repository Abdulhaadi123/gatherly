-- Plans a person swiped past in the deck (Phase 2).
CREATE TABLE "plan_skips" (
    "userId" UUID NOT NULL,
    "planId" UUID NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "plan_skips_pkey" PRIMARY KEY ("userId","planId")
);

CREATE INDEX "plan_skips_planId_idx" ON "plan_skips"("planId");

ALTER TABLE "plan_skips" ADD CONSTRAINT "plan_skips_planId_fkey" FOREIGN KEY ("planId") REFERENCES "plans"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "plan_skips" ADD CONSTRAINT "plan_skips_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
