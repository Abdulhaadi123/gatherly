-- The weekly games night that the app puts up in every city: never two for the same evening, also
-- when two servers plan at once. The same index finds the cities that have none ahead.
CREATE UNIQUE INDEX events_one_games_night ON "events" ("cityId", "startsAt") WHERE "isHostless";
