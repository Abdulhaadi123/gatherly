-- A talk lasts an hour at most. It begins with the first person who comes into an empty room.
ALTER TABLE "voice_rooms" ADD COLUMN "startedAt" TIMESTAMPTZ(3);
