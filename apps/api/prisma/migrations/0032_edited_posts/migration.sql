-- When the author last changed the words of a post: readers see that it was edited.
ALTER TABLE "posts" ADD COLUMN "editedAt" TIMESTAMPTZ(3);
