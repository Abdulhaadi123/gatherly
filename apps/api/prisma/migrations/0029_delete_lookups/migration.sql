-- Deleting a row makes Postgres look for whatever still points at it. Without these two, every
-- message erased after 30 days meant reading the whole table of messages, and every listing removed
-- with its seller the whole table of chats. Only rows that point at something are in them.
CREATE INDEX "messages_replyToId_idx" ON "messages" ("replyToId") WHERE "replyToId" IS NOT NULL;
CREATE INDEX "conversations_listingId_idx" ON "conversations" ("listingId") WHERE "listingId" IS NOT NULL;
