-- When each person last got the "events in your city" email.
ALTER TABLE "users" ADD COLUMN "eventDigestAt" TIMESTAMPTZ(3);
CREATE INDEX "users_eventDigestAt_idx" ON "users"("eventDigestAt");
