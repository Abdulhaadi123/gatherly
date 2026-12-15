-- Phase 1 additions: one-time email codes, account status reason, and two integrity rules
-- for friends and reports. Written against the committed 0001/0002 migrations.

-- ── Email one-time codes (verify email, reset password) ───────────────────────────
CREATE TYPE "EmailCodePurpose" AS ENUM ('VERIFY_EMAIL', 'RESET_PASSWORD');

CREATE TABLE "email_codes" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "purpose" "EmailCodePurpose" NOT NULL,
    "codeHash" TEXT NOT NULL,
    "attempts" SMALLINT NOT NULL DEFAULT 0,
    "expiresAt" TIMESTAMPTZ(3) NOT NULL,
    "consumedAt" TIMESTAMPTZ(3),
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "email_codes_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "email_codes_userId_purpose_createdAt_idx"
  ON "email_codes"("userId", "purpose", "createdAt" DESC);

ALTER TABLE "email_codes"
  ADD CONSTRAINT "email_codes_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "email_codes"
  ADD CONSTRAINT email_codes_attempts_nonneg CHECK ("attempts" >= 0);

-- ── Account status reason (admin-facing) ─────────────────────────────────────────
ALTER TABLE "users" ADD COLUMN "statusReason" TEXT;

-- ── Friends: exactly one connection row per pair, whoever asked first ────────────
-- The (requesterId, addresseeId) unique key alone would allow A->B and B->A as two rows.
CREATE UNIQUE INDEX connections_one_row_per_pair
  ON "connections" (LEAST("requesterId", "addresseeId"), GREATEST("requesterId", "addresseeId"));

-- ── Reports: a person cannot flood the queue with the same open report ───────────
CREATE UNIQUE INDEX reports_one_open_per_reporter_target
  ON "reports" ("reporterId", "targetType", "targetId")
  WHERE "status" IN ('OPEN', 'REVIEWING');
