-- Which session took over when a refresh token was used. With it, a phone that never received the
-- answer can ask again with the token it still has, instead of being signed out.
-- A plain pointer: the session it names is swept away on its own schedule.
ALTER TABLE "sessions" ADD COLUMN "replacedById" UUID;
