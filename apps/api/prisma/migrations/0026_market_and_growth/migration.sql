-- Phase 8 (Thrift, promos, campaigns, city recaps, referrals) and the rest of Phase 7 (calls, videos,
-- GIFs, compliments). The five tables below were planned in 0001 and no feature ever wrote to them,
-- so they are made again in the shape they are now used in.
DROP TABLE "weekly_recaps", "promos", "campaigns", "sponsors", "thrift_listings";

CREATE TYPE "CallStatus" AS ENUM ('RINGING', 'ACTIVE', 'ENDED', 'MISSED', 'DECLINED');
CREATE TYPE "ComplimentKind" AS ENUM ('GREAT_ENERGY', 'KIND', 'FUNNY', 'GOOD_LISTENER', 'INTERESTING', 'WELCOMING');
ALTER TYPE "MessageKind" ADD VALUE 'VIDEO';

CREATE TABLE "thrift_listings" (
    "id" UUID NOT NULL,
    "sellerId" UUID NOT NULL,
    "cityId" UUID NOT NULL,
    "title" TEXT NOT NULL,
    "priceMinor" INTEGER NOT NULL,
    "currency" CHAR(3) NOT NULL DEFAULT 'PKR',
    "photoKey" TEXT NOT NULL,
    "status" "ListingStatus" NOT NULL DEFAULT 'PENDING',
    "reviewNote" TEXT,
    "reviewedById" UUID,
    "reviewedAt" TIMESTAMPTZ(3),
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "thrift_listings_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "promos" (
    "id" UUID NOT NULL,
    "title" TEXT NOT NULL,
    "body" TEXT,
    "imageKey" TEXT,
    "link" TEXT,
    "cityId" UUID,
    "startsAt" TIMESTAMPTZ(3) NOT NULL,
    "endsAt" TIMESTAMPTZ(3) NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "promos_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "campaigns" (
    "id" UUID NOT NULL,
    "type" TEXT NOT NULL DEFAULT 'campaign',
    "name" TEXT NOT NULL,
    "title" TEXT,
    "body" TEXT,
    "route" TEXT,
    "cityId" UUID,
    "scheduledFor" TIMESTAMPTZ(3) NOT NULL,
    "cursor" UUID,
    "sentCount" INTEGER NOT NULL DEFAULT 0,
    "sentAt" TIMESTAMPTZ(3),
    "cancelledAt" TIMESTAMPTZ(3),
    "createdById" UUID,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "campaigns_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "sponsors" (
    "id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "cityId" UUID,
    "logoKey" TEXT,
    "link" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "sponsors_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "city_recaps" (
    "id" UUID NOT NULL,
    "cityId" UUID NOT NULL,
    "weekStart" DATE NOT NULL,
    "payload" JSONB NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "city_recaps_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "referrals" (
    "ownerId" UUID NOT NULL,
    "code" VARCHAR(12) NOT NULL,
    "usedById" UUID,
    "usedAt" TIMESTAMPTZ(3),
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "referrals_pkey" PRIMARY KEY ("ownerId")
);

CREATE TABLE "event_compliments" (
    "id" UUID NOT NULL,
    "eventId" UUID NOT NULL,
    "fromUserId" UUID NOT NULL,
    "toUserId" UUID NOT NULL,
    "kind" "ComplimentKind" NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "event_compliments_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "calls" (
    "id" UUID NOT NULL,
    "conversationId" UUID NOT NULL,
    "callerId" UUID NOT NULL,
    "status" "CallStatus" NOT NULL DEFAULT 'RINGING',
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "answeredAt" TIMESTAMPTZ(3),
    "endedAt" TIMESTAMPTZ(3),

    CONSTRAINT "calls_pkey" PRIMARY KEY ("id")
);

ALTER TABLE "conversations" ADD COLUMN "listingId" UUID;
ALTER TABLE "messages" ADD COLUMN "posterKey" TEXT, ADD COLUMN "gifUrl" TEXT;
-- Being put in a chat with strangers is something to ask for.
ALTER TABLE "user_settings" ALTER COLUMN "smallGroupActivities" SET DEFAULT false;
ALTER TABLE "user_settings" ADD COLUMN "smallGroupAt" TIMESTAMPTZ(3);

CREATE INDEX "calls_conversationId_id_idx" ON "calls"("conversationId", "id");
CREATE INDEX "calls_status_createdAt_idx" ON "calls"("status", "createdAt");
CREATE INDEX "event_compliments_toUserId_id_idx" ON "event_compliments"("toUserId", "id");
CREATE UNIQUE INDEX "event_compliments_eventId_fromUserId_toUserId_key" ON "event_compliments"("eventId", "fromUserId", "toUserId");
CREATE UNIQUE INDEX "city_recaps_cityId_weekStart_key" ON "city_recaps"("cityId", "weekStart");
CREATE INDEX "promos_isActive_startsAt_endsAt_idx" ON "promos"("isActive", "startsAt", "endsAt");
CREATE UNIQUE INDEX "referrals_code_key" ON "referrals"("code");
CREATE UNIQUE INDEX "referrals_usedById_key" ON "referrals"("usedById");
CREATE INDEX "thrift_listings_cityId_status_id_idx" ON "thrift_listings"("cityId", "status", "id");
CREATE INDEX "thrift_listings_sellerId_id_idx" ON "thrift_listings"("sellerId", "id");
CREATE INDEX "thrift_listings_status_id_idx" ON "thrift_listings"("status", "id");
CREATE INDEX thrift_listings_title_trgm ON "thrift_listings" USING gin ("title" gin_trgm_ops);
-- What is still to be sent, and one unfinished call per chat.
CREATE INDEX campaigns_due ON "campaigns" ("scheduledFor") WHERE "sentAt" IS NULL AND "cancelledAt" IS NULL;
CREATE UNIQUE INDEX calls_one_at_a_time ON "calls" ("conversationId") WHERE "status" IN ('RINGING', 'ACTIVE');
-- Friends' news on Home and the city recap look for what is recent.
CREATE INDEX "community_members_userId_joinedAt_idx" ON "community_members" ("userId", "joinedAt");
-- Who may be put in a small group: few people ask for it.
CREATE INDEX user_settings_small_groups ON "user_settings" ("smallGroupAt") WHERE "smallGroupActivities";

ALTER TABLE "thrift_listings" ADD CONSTRAINT thrift_price_range CHECK ("priceMinor" BETWEEN 30000 AND 1000000000);
ALTER TABLE "promos" ADD CONSTRAINT promos_time_order CHECK ("endsAt" > "startsAt");
ALTER TABLE "event_compliments" ADD CONSTRAINT compliments_not_self CHECK ("fromUserId" <> "toUserId");
ALTER TABLE "referrals" ADD CONSTRAINT referrals_not_self CHECK ("ownerId" <> "usedById");

ALTER TABLE "conversations" ADD CONSTRAINT "conversations_listingId_fkey" FOREIGN KEY ("listingId") REFERENCES "thrift_listings"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "calls" ADD CONSTRAINT "calls_conversationId_fkey" FOREIGN KEY ("conversationId") REFERENCES "conversations"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "calls" ADD CONSTRAINT "calls_callerId_fkey" FOREIGN KEY ("callerId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "event_compliments" ADD CONSTRAINT "event_compliments_eventId_fkey" FOREIGN KEY ("eventId") REFERENCES "events"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "event_compliments" ADD CONSTRAINT "event_compliments_fromUserId_fkey" FOREIGN KEY ("fromUserId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "event_compliments" ADD CONSTRAINT "event_compliments_toUserId_fkey" FOREIGN KEY ("toUserId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "city_recaps" ADD CONSTRAINT "city_recaps_cityId_fkey" FOREIGN KEY ("cityId") REFERENCES "cities"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "promos" ADD CONSTRAINT "promos_cityId_fkey" FOREIGN KEY ("cityId") REFERENCES "cities"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "campaigns" ADD CONSTRAINT "campaigns_cityId_fkey" FOREIGN KEY ("cityId") REFERENCES "cities"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "sponsors" ADD CONSTRAINT "sponsors_cityId_fkey" FOREIGN KEY ("cityId") REFERENCES "cities"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "referrals" ADD CONSTRAINT "referrals_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "referrals" ADD CONSTRAINT "referrals_usedById_fkey" FOREIGN KEY ("usedById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "thrift_listings" ADD CONSTRAINT "thrift_listings_sellerId_fkey" FOREIGN KEY ("sellerId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "thrift_listings" ADD CONSTRAINT "thrift_listings_cityId_fkey" FOREIGN KEY ("cityId") REFERENCES "cities"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "thrift_listings" ADD CONSTRAINT "thrift_listings_reviewedById_fkey" FOREIGN KEY ("reviewedById") REFERENCES "admin_users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
