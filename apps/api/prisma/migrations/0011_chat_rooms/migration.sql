-- Chat (Phase 4): one chat per circle, event and plan, and counting unread messages by time.
CREATE UNIQUE INDEX conversations_one_per_circle ON "conversations" ("communityId") WHERE "type" = 'COMMUNITY';
CREATE UNIQUE INDEX conversations_one_per_event ON "conversations" ("eventId") WHERE "type" = 'EVENT';
CREATE UNIQUE INDEX conversations_one_per_plan ON "conversations" ("planId") WHERE "type" = 'PLAN';
CREATE INDEX "messages_conversationId_createdAt_idx" ON "messages" ("conversationId", "createdAt");
