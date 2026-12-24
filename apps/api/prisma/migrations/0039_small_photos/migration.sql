-- A small copy of every profile photo, for the round pictures in lists: about 20 KB instead of 500.
ALTER TABLE "user_photos" ADD COLUMN "smallKey" TEXT;
