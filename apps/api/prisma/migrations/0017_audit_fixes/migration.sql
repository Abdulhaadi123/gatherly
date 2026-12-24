-- What the audit of phases 0 to 6 found in the database.

-- One live receipt per seat and one live refund per payment, however fast someone taps.
CREATE UNIQUE INDEX "payments_one_live" ON "payments"("registrationId") WHERE "status" IN ('SUBMITTED', 'VERIFIED');
CREATE UNIQUE INDEX "refund_requests_one_live" ON "refund_requests"("paymentId") WHERE "status" <> 'REJECTED';

-- Never written: the unique rows above, one registration per person and event, and one payment per
-- provider reference are what stop a second charge.
ALTER TABLE "registrations" DROP COLUMN "idempotencyKey";
ALTER TABLE "payments" DROP COLUMN "idempotencyKey";

-- A message the phone sends again is found by an index, not by reading everything its sender wrote.
ALTER TABLE "messages" ADD COLUMN "clientId" UUID;
UPDATE "messages" SET "clientId" = ("metadata" ->> 'clientId')::uuid WHERE "metadata" ? 'clientId';
CREATE UNIQUE INDEX "messages_senderId_clientId_key" ON "messages"("senderId", "clientId");

-- Columns that are looked up by and had no index. The first is read every time a profile is opened.
CREATE INDEX "profile_change_requests_userId_status_idx" ON "profile_change_requests"("userId", "status");
CREATE INDEX "payments_registrationId_idx" ON "payments"("registrationId");
CREATE INDEX "refund_requests_paymentId_idx" ON "refund_requests"("paymentId");
CREATE INDEX "registrations_ticketTypeId_idx" ON "registrations"("ticketTypeId");

-- The admin panel finds people by part of an email.
CREATE INDEX "users_email_trgm" ON "users" USING GIN ("email" gin_trgm_ops);
