-- The card under a post with a link: { url, host, title, description }.
ALTER TABLE "posts" ADD COLUMN "linkPreview" JSONB;
