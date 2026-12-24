-- The game tables existed since the first migration but nothing ever wrote to them, so they are
-- shaped for the real thing here instead of being altered column by column.
DROP TABLE "game_players";
DROP TABLE "game_stats";
DROP TABLE "game_sessions";

CREATE TYPE "GameResult" AS ENUM ('WIN', 'LOSS', 'DRAW');

CREATE TABLE "game_sessions" (
    "id" UUID NOT NULL,
    "conversationId" UUID NOT NULL,
    "messageId" UUID,
    "type" "GameType" NOT NULL,
    "status" "GameStatus" NOT NULL DEFAULT 'CHALLENGE_OPEN',
    "createdById" UUID NOT NULL,
    "options" JSONB,
    "state" JSONB,
    "turnUserId" UUID,
    "version" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "startedAt" TIMESTAMPTZ(3),
    "endedAt" TIMESTAMPTZ(3),
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "game_sessions_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "game_players" (
    "sessionId" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "seat" SMALLINT NOT NULL,
    "result" "GameResult",
    "score" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "game_players_pkey" PRIMARY KEY ("sessionId","userId")
);

CREATE TABLE "game_stats" (
    "userId" UUID NOT NULL,
    "type" "GameType" NOT NULL,
    "wins" INTEGER NOT NULL DEFAULT 0,
    "losses" INTEGER NOT NULL DEFAULT 0,
    "draws" INTEGER NOT NULL DEFAULT 0,
    "points" INTEGER NOT NULL DEFAULT 0,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "game_stats_pkey" PRIMARY KEY ("userId","type")
);

CREATE TABLE "voice_participants" (
    "userId" UUID NOT NULL,
    "roomId" UUID NOT NULL,
    "isMuted" BOOLEAN NOT NULL DEFAULT true,
    "joinedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "seenAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "voice_participants_pkey" PRIMARY KEY ("userId")
);

CREATE UNIQUE INDEX "game_sessions_messageId_key" ON "game_sessions"("messageId");
CREATE INDEX "game_sessions_conversationId_status_idx" ON "game_sessions"("conversationId", "status");
CREATE INDEX "game_sessions_status_updatedAt_idx" ON "game_sessions"("status", "updatedAt");
CREATE INDEX "game_sessions_createdById_createdAt_idx" ON "game_sessions"("createdById", "createdAt");
CREATE INDEX "game_players_userId_idx" ON "game_players"("userId");
CREATE UNIQUE INDEX "game_players_sessionId_seat_key" ON "game_players"("sessionId", "seat");
CREATE INDEX "game_stats_type_wins_idx" ON "game_stats"("type", "wins" DESC);
CREATE INDEX "game_stats_type_points_idx" ON "game_stats"("type", "points" DESC);
CREATE INDEX "voice_participants_roomId_joinedAt_idx" ON "voice_participants"("roomId", "joinedAt");

ALTER TABLE "game_sessions" ADD CONSTRAINT "game_sessions_conversationId_fkey" FOREIGN KEY ("conversationId") REFERENCES "conversations"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "game_sessions" ADD CONSTRAINT "game_sessions_messageId_fkey" FOREIGN KEY ("messageId") REFERENCES "messages"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "game_players" ADD CONSTRAINT "game_players_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "game_sessions"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "game_players" ADD CONSTRAINT "game_players_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "game_stats" ADD CONSTRAINT "game_stats_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "voice_participants" ADD CONSTRAINT "voice_participants_roomId_fkey" FOREIGN KEY ("roomId") REFERENCES "voice_rooms"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "voice_participants" ADD CONSTRAINT "voice_participants_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
