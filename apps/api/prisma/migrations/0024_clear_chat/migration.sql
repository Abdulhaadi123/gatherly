-- "Delete chat": gone from my own list and emptied for me, while the other person keeps theirs.
ALTER TABLE "conversation_members" ADD COLUMN "clearedAt" TIMESTAMPTZ(3);
ALTER TABLE "conversation_members" ADD COLUMN "hidden" BOOLEAN NOT NULL DEFAULT false;
