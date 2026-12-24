-- The Lounge: one circle per city that everybody there is in, made by the app, with a group chat.
ALTER TABLE "communities" ALTER COLUMN "createdById" DROP NOT NULL;
ALTER TABLE "communities" ADD COLUMN "isLounge" BOOLEAN NOT NULL DEFAULT false;
CREATE UNIQUE INDEX communities_one_lounge ON "communities" ("cityId") WHERE "isLounge";
-- Only the app makes a circle without a creator.
ALTER TABLE "communities" ADD CONSTRAINT communities_creator CHECK ("isLounge" OR "createdById" IS NOT NULL);

ALTER TYPE "ConversationType" ADD VALUE 'CIRCLE';
ALTER TABLE "conversations" ADD COLUMN "communityId" UUID;
ALTER TABLE "conversations" ADD CONSTRAINT "conversations_communityId_fkey"
  FOREIGN KEY ("communityId") REFERENCES "communities"("id") ON DELETE CASCADE ON UPDATE CASCADE;
CREATE UNIQUE INDEX "conversations_communityId_key" ON "conversations" ("communityId");

ALTER TABLE "conversation_members" ADD COLUMN "alertsOn" BOOLEAN NOT NULL DEFAULT false;
-- Those few who want to hear a Lounge, among the many thousands who are in it.
CREATE INDEX conversation_members_alerts ON "conversation_members" ("conversationId") WHERE "alertsOn";
