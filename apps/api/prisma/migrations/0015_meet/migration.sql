-- The Meet deck reads one city's active people, most recently active first.
CREATE INDEX "users_cityId_status_lastActiveAt_idx" ON "users"("cityId", "status", "lastActiveAt" DESC NULLS LAST);
-- "Likes left today" is counted on every swipe; a heavy swiper keeps thousands of rows.
CREATE INDEX "meet_swipes_swiperId_createdAt_idx" ON "meet_swipes"("swiperId", "createdAt");
-- A store can give a boost away (promo code, sandbox): the sale is still recorded, at zero.
ALTER TABLE "payments" DROP CONSTRAINT payments_amount_positive;
ALTER TABLE "payments" ADD CONSTRAINT payments_amount_positive
  CHECK ("amountMinor" > 0 OR ("purpose" = 'PROFILE_BOOST' AND "amountMinor" = 0));
-- One paid boost is spent once, however many times "start" is pressed.
CREATE UNIQUE INDEX "meet_boosts_paymentId_key" ON "meet_boosts"("paymentId");

-- Where someone roughly is, kept only while they share their distance.
ALTER TABLE "users" ADD COLUMN "latitude" DOUBLE PRECISION, ADD COLUMN "longitude" DOUBLE PRECISION;

-- Meet Premium, beside the two Meet Plus plans.
ALTER TYPE "SubscriptionPlan" ADD VALUE 'PREMIUM';

-- A boost that came with a Premium month, and what people did with a boosted card.
ALTER TABLE "meet_boosts" ADD COLUMN "includedWith" TEXT, ADD COLUMN "passesGained" INTEGER NOT NULL DEFAULT 0;
CREATE UNIQUE INDEX "meet_boosts_includedWith_key" ON "meet_boosts"("includedWith");

-- A Premium message to somebody without matching: the chat stays open for both.
ALTER TABLE "conversations" ADD COLUMN "introducedById" UUID, ADD COLUMN "introducedAt" TIMESTAMPTZ(3);
ALTER TABLE "conversations" ADD CONSTRAINT "conversations_introducedById_fkey"
  FOREIGN KEY ("introducedById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
CREATE INDEX "conversations_introducedById_introducedAt_idx" ON "conversations"("introducedById", "introducedAt");

-- Travel Mode: browsing Meet in another city.
CREATE TABLE "meet_travel" (
  "userId" UUID NOT NULL,
  "cityId" UUID,
  "trialStartedAt" TIMESTAMPTZ(3),
  CONSTRAINT "meet_travel_pkey" PRIMARY KEY ("userId"),
  CONSTRAINT "meet_travel_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "meet_travel_cityId_fkey" FOREIGN KEY ("cityId") REFERENCES "cities"("id") ON DELETE SET NULL ON UPDATE CASCADE
);
CREATE INDEX "meet_travel_cityId_idx" ON "meet_travel"("cityId");
